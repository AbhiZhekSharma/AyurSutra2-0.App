param(
    [ValidateSet('Start', 'Stop', 'Status', 'Run')]
    [string]$Action = 'Status',
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath($PSScriptRoot)
Set-Location -LiteralPath $projectRoot
$runtime = Join-Path $projectRoot '.ayursutra-local'
$stopFile = Join-Path $runtime 'stop.request'
$stateFile = Join-Path $runtime 'state.json'
$supervisorLog = Join-Path $runtime 'supervisor.log'
$portalUrl = 'http://localhost:8080/portal'
$sha = [Security.Cryptography.SHA256]::Create()
try { $digest = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($projectRoot.ToUpperInvariant())) }
finally { $sha.Dispose() }
$taskName = 'AyurSutra-Local-' + [BitConverter]::ToString($digest).Replace('-', '').Substring(0, 16)

function Get-LocalTask {
    Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue
}

function Invoke-Probe([string]$Url) {
    try {
        $body = & curl.exe --silent --fail --noproxy '*' --connect-timeout 2 --max-time 10 $Url
        if ($LASTEXITCODE -eq 0) { return ($body -join [Environment]::NewLine) }
    } catch { return $null }
    return $null
}

function Test-Api([string]$Url) {
    $body = Invoke-Probe $Url
    if (!$body) { return $false }
    try {
        $health = $body | ConvertFrom-Json
        return ($health.status -eq 'ok' -and $health.database -eq 'up')
    } catch { return $false }
}

function Test-Portal([string]$Base) {
    $landing = Invoke-Probe "$Base/"
    $portal = Invoke-Probe "$Base/portal"
    if ($landing -notmatch '<div id="root">' -or $portal -notmatch '<div id="root">') { return $false }
    if ($portal -notmatch 'src="(/assets/[^" ]+\.js)"') { return $false }
    return [bool](Invoke-Probe ($Base + $Matches[1]))
}

function Test-StopRequested {
    Test-Path -LiteralPath $stopFile -PathType Leaf
}

function Test-LocalPort([int]$Port) {
    return [bool]([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() | Where-Object Port -eq $Port)
}

function Invoke-BoundedProcess([string]$Executable, [string]$Arguments, [string]$Directory, [int]$Seconds, [string]$LogName) {
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $Executable
    $info.Arguments = $Arguments
    $info.WorkingDirectory = $Directory
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $process = New-Object Diagnostics.Process
    $process.StartInfo = $info
    try {
        [void]$process.Start()
        $stdout = $process.StandardOutput.ReadToEndAsync()
        $stderr = $process.StandardError.ReadToEndAsync()
        $deadline = (Get-Date).AddSeconds($Seconds)
        if (!$process.WaitForExit($Seconds * 1000)) {
            $process.Kill()
            Add-Content -LiteralPath (Join-Path $runtime $LogName) -Value 'Local command exceeded its bounded timeout.'
            return $false
        }
        $waitMs = [Math]::Max(0, [int]($deadline - (Get-Date)).TotalMilliseconds)
        if ([Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr), $waitMs)) {
            ($stdout.Result + $stderr.Result) | Set-Content -LiteralPath (Join-Path $runtime $LogName)
        } else {
            'Command exited while a descendant still held the output pipe.' | Set-Content -LiteralPath (Join-Path $runtime $LogName)
        }
        return ($process.ExitCode -eq 0)
    } finally { $process.Dispose() }
}

function Test-DockerEngine([string]$Executable) {
    return (Invoke-BoundedProcess $Executable 'version --format {{.Server.Version}}' $projectRoot 15 'docker-health.log')
}

function Test-ProjectPostgres([string]$Executable) {
    $log = 'postgres-health.log'
    if (!(Invoke-BoundedProcess $Executable 'inspect --format {{.State.Health.Status}} ayursutra-postgres' $projectRoot 15 $log)) { return $false }
    return ((Get-Content -LiteralPath (Join-Path $runtime $log) -Raw).Trim() -eq 'healthy' -and (Test-LocalPort 5432))
}

function Start-DockerDesktop([string]$Executable) {
    [void](Invoke-BoundedProcess $Executable 'desktop start --timeout 60' $projectRoot 70 'docker-start.log')
}

function Write-Stage([string]$Message) {
    Add-Content -LiteralPath $supervisorLog -Value ('{0} {1}' -f (Get-Date -Format 's'), $Message)
}

function Save-State([string]$Phase, [object[]]$Children = @()) {
    @{ phase = $Phase; supervisor = $PID; children = $Children; updated = (Get-Date -Format 's') } |
        ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $stateFile -Encoding UTF8
}

function Read-State {
    try { Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json } catch { return $null }
}

function Test-OwnedChild($Entry) {
    try {
        $process = Get-Process -Id $Entry.id -ErrorAction Stop
        if ($process.StartTime.ToUniversalTime().ToString('o') -ne $Entry.startedUtc -or $process.ProcessName -ne 'node') { return $false }
        $details = Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f [int]$Entry.id)
        return ($details.CommandLine -and $details.CommandLine.IndexOf($Entry.entryPoint, [StringComparison]::OrdinalIgnoreCase) -ge 0)
    } catch { return $false }
}

function Test-OwnedReady($State) {
    if (!$State -or $State.phase -ne 'Ready' -or @($State.children).Count -ne 2) { return $false }
    foreach ($entry in $State.children) {
        if (!(Test-OwnedChild $entry)) { return $false }
        if (!(Test-LocalPort $entry.port)) { return $false }
    }
    return $true
}

function Write-Status {
    $task = Get-LocalTask
    $state = Read-State
    $phase = if ($state) { $state.phase } else { 'Not started' }
    $taskState = if ($task) { $task.State } else { 'Not registered' }
    Write-Host "Windows task: $taskState. Last supervisor phase: $phase."
    Get-NetTCPConnection -State Listen -LocalPort 3000,8080,5432 -ErrorAction SilentlyContinue |
        Sort-Object LocalPort | Format-Table LocalAddress,LocalPort,OwningProcess -AutoSize | Out-Host
    foreach ($entry in $state.children) {
        Write-Host "$($entry.name) PID $($entry.id), still owned: $(Test-OwnedChild $entry)"
    }
    $api = Test-Api 'http://127.0.0.1:3000/api/v1/health'
    $local = Test-Portal 'http://localhost:8080'
    $numeric = Test-Portal 'http://127.0.0.1:8080'
    $proxy = Test-Api 'http://localhost:8080/api/v1/health'
    Write-Host "Backend and PostgreSQL: $api"
    Write-Host "Landing and portal via localhost: $local; via 127.0.0.1: $numeric; API proxy: $proxy"
    if (Get-Command docker.exe -ErrorAction SilentlyContinue) {
        if (Invoke-BoundedProcess (Get-Command docker.exe).Source 'compose ps postgres' $projectRoot 15 'docker-status.log') {
            Get-Content -LiteralPath (Join-Path $runtime 'docker-status.log') | Out-Host
        } else { Write-Host 'Docker container status query timed out; see docker-status.log.' }
    }
    Write-Host "Logs: $runtime"
    return ($api -and $local -and $numeric -and $proxy)
}

function Start-LocalTask {
    New-Item -ItemType Directory -Path $runtime -Force | Out-Null
    $existing = Get-LocalTask
    $launcher = Join-Path $projectRoot 'AYURSUTRA_TASK.vbs'
    $command = (Get-Command wscript.exe).Source
    $arguments = '//B //Nologo "' + $launcher + '"'
    if (!$existing -or ($existing.State -ne 'Running' -and $existing.Actions.Arguments -ne $arguments)) {
        $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
        $scheduledAction = New-ScheduledTaskAction -Execute $command -Argument $arguments -WorkingDirectory $projectRoot
        $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
        $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
        Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $scheduledAction -Principal $principal -Settings $settings -Description 'On-demand loopback services for this AyurSutra checkout. No automatic trigger.' -Force | Out-Null
    }
    if ((Get-LocalTask).State -notin @('Running','Queued')) {
        $oldState = Read-State
        foreach ($entry in $oldState.children) {
            if (Test-OwnedChild $entry) { throw 'A prior local process is still running. Use STOP_AYURSUTRA.bat before restarting.' }
        }
        if (Test-StopRequested) { Remove-Item -LiteralPath $stopFile }
        Save-State 'Starting'
        Start-ScheduledTask -TaskName $taskName -TaskPath '\'
    }
    Write-Host 'Waiting for the local database, API, and frontend...'
    $deadline = (Get-Date).AddMinutes(6)
    $grace = (Get-Date).AddSeconds(20)
    while ((Get-Date) -lt $deadline) {
        $state = Read-State
        $currentTask = Get-LocalTask
        if ($state -and $state.phase -eq 'Failed') { throw "Startup failed. See $supervisorLog and the app logs." }
        if ($currentTask.State -notin @('Running','Queued') -and (Get-Date) -gt $grace) {
            $result = ($currentTask | Get-ScheduledTaskInfo).LastTaskResult
            throw "The Windows task exited before the services were ready (result $result). See $supervisorLog."
        }
        if ($currentTask.State -eq 'Running' -and (Test-OwnedReady $state) -and
            (Test-Api 'http://127.0.0.1:3000/api/v1/health') -and
            (Test-Portal 'http://localhost:8080') -and (Test-Portal 'http://127.0.0.1:8080') -and
            (Test-Api 'http://localhost:8080/api/v1/health')) {
            Write-Host "AyurSutra is ready at $portalUrl"
            if (!$NoBrowser) { Start-Process $portalUrl }
            return
        }
        Start-Sleep -Seconds 2
    }
    throw "Startup has not reached readiness. Inspect $supervisorLog or run CHECK_STATUS.bat."
}

function Start-SupervisedApp($App, [string]$Node) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $argument = ($App.args + ' "' + $App.entry + '"' + $App.suffix).Trim()
    $stdout = Join-Path $runtime "$($App.name)-$stamp.stdout.log"
    $stderr = Join-Path $runtime "$($App.name)-$stamp.stderr.log"
    $process = Start-Process -FilePath $Node -ArgumentList $argument -WorkingDirectory $App.directory -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    Write-Stage "Started $($App.name) on port $($App.port)."
    return @{
        process = $process
        entry = @{ id = $process.Id; startedUtc = $process.StartTime.ToUniversalTime().ToString('o'); name = $App.name; port = $App.port; entryPoint = $App.entry }
    }
}

function Invoke-Supervisor {
    $running = @{}
    $restarts = @{ backend = @(); frontend = @() }
    $failed = $false
    New-Item -ItemType Directory -Path $runtime -Force | Out-Null
    try {
        Write-Stage 'Starting the on-demand Windows supervisor.'
        Save-State 'Starting'
        if (Test-StopRequested) { return }
        Write-Stage 'Resolving the Node and Docker executables.'
        $node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
        $docker = (Get-Command docker.exe -CommandType Application | Select-Object -First 1).Source
        $backendRoot = Join-Path $projectRoot 'backend'
        $frontendRoot = Join-Path $projectRoot 'frontend'
        $envFile = Join-Path $backendRoot '.env'
        $vite = Join-Path $frontendRoot 'node_modules\vite\bin\vite.js'
        if (!(Test-Path -LiteralPath $envFile -PathType Leaf) -or !(Test-Path -LiteralPath $vite -PathType Leaf) -or
            !(Test-Path -LiteralPath (Join-Path $backendRoot 'node_modules\.bin\tsc.cmd') -PathType Leaf)) {
            throw 'Local configuration or existing dependencies are missing. Follow README.md.'
        }
        Write-Stage 'Checking the existing local configuration.'
        & $node "--env-file=$envFile" (Join-Path $projectRoot 'ayursutra-local-config.cjs')
        if ($LASTEXITCODE -ne 0) { throw 'Expected the local development database, port 3000, and the localhost:8080 application origin.' }
        Write-Stage 'Checking the application ports.'
        foreach ($port in 3000,8080) {
            if (Test-LocalPort $port) {
                throw "Port $port already has a listener. No existing process was stopped."
            }
        }
        Write-Stage 'Checking the Docker API.'
        $engineReady = Test-DockerEngine $docker
        if (!$engineReady) {
            Write-Stage 'Starting Docker Desktop.'
            Start-DockerDesktop $docker
        }
        $engineDeadline = (Get-Date).AddSeconds(90)
        while (!$engineReady -and (Get-Date) -lt $engineDeadline -and !(Test-StopRequested)) {
            $engineReady = Test-DockerEngine $docker
            if (!$engineReady) { Start-Sleep -Seconds 3 }
        }
        if (Test-StopRequested) { return }
        if (!$engineReady) { throw 'Docker engine is still unavailable. Open Docker Desktop and inspect its engine status.' }
        if (!(Test-ProjectPostgres $docker)) {
            Write-Stage 'Waiting for the existing Compose database.'
            $composeReady = Invoke-BoundedProcess $docker 'compose up -d --no-recreate --pull never --wait --wait-timeout 60 postgres' $projectRoot 80 'docker-compose.log'
            if (!(Test-StopRequested) -and !$composeReady -and !(Test-ProjectPostgres $docker)) {
                throw 'PostgreSQL did not become healthy within the bounded timeout. Inspect docker-compose.log and Docker Desktop.'
            }
        } else { Write-Stage 'Reusing the healthy project PostgreSQL container.' }
        if (Test-StopRequested) { return }
        Write-Stage 'Building the backend with the existing installed dependencies.'
        if (!(Invoke-BoundedProcess $node ('"' + (Join-Path $backendRoot 'node_modules\typescript\bin\tsc') + '"') $backendRoot 90 'backend-build.log')) { throw 'Backend compilation failed or timed out. See backend-build.log.' }
        if (Test-StopRequested) { return }
        Write-Stage 'Building the frontend for stable local preview.'
        $buildArgs = '"' + $vite + '" build'
        $built = Invoke-BoundedProcess $node $buildArgs $frontendRoot 120 'frontend-build.log'
        if (!$built -and !(Test-StopRequested)) {
            $lastBuildLine = Get-Content -LiteralPath (Join-Path $runtime 'frontend-build.log') -Tail 1
            if ($lastBuildLine -eq 'Local command exceeded its bounded timeout.') {
                Write-Stage 'The frontend build timed out. Retrying once.'
                $built = Invoke-BoundedProcess $node $buildArgs $frontendRoot 120 'frontend-build-retry.log'
            }
        }
        if (Test-StopRequested) { return }
        if (!$built) { throw 'Frontend compilation failed. See frontend-build.log and, if retried, frontend-build-retry.log.' }
        if (Test-StopRequested) { return }

        $apps = @(
            @{ name = 'backend'; port = 3000; directory = $backendRoot; entry = (Join-Path $backendRoot 'dist\main.js'); args = ('--env-file="' + $envFile + '"'); suffix = '' },
            @{ name = 'frontend'; port = 8080; directory = $frontendRoot; entry = $vite; args = ''; suffix = ' preview --host 127.0.0.1 --port 8080 --strictPort' }
        )
        foreach ($app in $apps) {
            $running[$app.name] = Start-SupervisedApp $app $node
            Save-State 'Starting' @($running.Values | ForEach-Object { $_.entry })
        }
        $ready = $false
        $deadline = (Get-Date).AddSeconds(90)
        while ((Get-Date) -lt $deadline -and !(Test-StopRequested)) {
            foreach ($app in $apps) {
                $process = $running[$app.name].process
                if ($process.HasExited) { throw "$($app.name) exited during startup with code $($process.ExitCode). See its stdout and stderr logs." }
            }
            $apiReady = Test-Api 'http://127.0.0.1:3000/api/v1/health'
            $portalReady = Test-Portal 'http://127.0.0.1:8080'
            $proxyReady = $apiReady -and (Test-Api 'http://127.0.0.1:8080/api/v1/health')
            if ($apiReady -and $portalReady -and $proxyReady) { $ready = $true; break }
            Start-Sleep -Seconds 2
        }
        if (Test-StopRequested) { return }
        if (!$ready) { throw "Local readiness timed out. Database-backed API: $apiReady. Frontend and script asset: $portalReady. API proxy: $proxyReady. See the app logs." }
        Save-State 'Ready' @($running.Values | ForEach-Object { $_.entry })
        Write-Stage 'Local application is ready.'
        $recovering = $false
        while (!(Test-StopRequested)) {
            foreach ($app in $apps) {
                $child = $running[$app.name]
                if (!$child.process.HasExited) { continue }
                $now = Get-Date
                $recent = @($restarts[$app.name] | Where-Object { $_ -gt $now.AddMinutes(-2) })
                if ($recent.Count -ge 4) { throw "$($app.name) exceeded its restart budget. See the app logs." }
                Write-Stage "$($app.name) exited. Restarting the owned service."
                Save-State 'Restarting' @($running.Values | ForEach-Object { $_.entry })
                Start-Sleep -Seconds 2
                if (Test-StopRequested) { return }
                if (Test-LocalPort $app.port) { throw "Port $($app.port) has another listener. No existing process was stopped." }
                $restarts[$app.name] = $recent + $now
                $running[$app.name] = Start-SupervisedApp $app $node
                Save-State 'Restarting' @($running.Values | ForEach-Object { $_.entry })
                $recovering = $true
            }
            if ($recovering -and (Test-Api 'http://127.0.0.1:8080/api/v1/health') -and (Test-Portal 'http://127.0.0.1:8080')) {
                Save-State 'Ready' @($running.Values | ForEach-Object { $_.entry })
                Write-Stage 'Local application recovered.'
                $recovering = $false
            }
            Start-Sleep -Seconds 2
        }
    } catch {
        $failed = $true
        Write-Stage $_.Exception.Message
        throw
    } finally {
        $children = @($running.Values | ForEach-Object { $_.entry })
        foreach ($entry in $children) {
            if (Test-OwnedChild $entry) { Stop-Process -Id $entry.id -ErrorAction SilentlyContinue }
        }
        Save-State $(if ($failed) { 'Failed' } else { 'Stopped' }) $children
    }
}

function Stop-LocalTask {
    if ((Get-LocalTask).State -in @('Running','Queued')) {
        New-Item -ItemType File -Path $stopFile -Force | Out-Null
        $deadline = (Get-Date).AddSeconds(75)
        while ((Get-LocalTask).State -in @('Running','Queued') -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 2 }
        if ((Get-LocalTask).State -in @('Running','Queued')) { throw 'AyurSutra is still shutting down. Recheck with CHECK_STATUS.bat.' }
    }
    $state = Read-State
    foreach ($entry in $state.children) {
        if (Test-OwnedChild $entry) { Stop-Process -Id $entry.id -ErrorAction Stop }
    }
    if (Get-Command docker.exe -ErrorAction SilentlyContinue) {
        if (Test-DockerEngine 'docker.exe') {
            if (!(Invoke-BoundedProcess (Get-Command docker.exe).Source 'compose stop --timeout 15 postgres' $projectRoot 30 'docker-stop.log')) { throw 'Could not stop the project PostgreSQL service within the bounded timeout.' }
        }
    }
    Write-Host 'AyurSutra stopped. Docker Desktop and the database volume were left intact.'
}

try {
    switch ($Action) {
        'Start' { Start-LocalTask }
        'Stop' { Stop-LocalTask }
        'Status' { if (!(Write-Status)) { exit 1 } }
        'Run' { Invoke-Supervisor }
    }
    exit 0
} catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
}
