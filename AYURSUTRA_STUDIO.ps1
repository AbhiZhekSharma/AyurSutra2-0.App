param([ValidateSet('Start','Stop','Run')][string]$Action = 'Start', [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath($PSScriptRoot)
$runtime = Join-Path $projectRoot '.ayursutra-local'
$stateFile = Join-Path $runtime 'studio-process.json'
$taskName = 'AyurSutra-Studio-7379B9A1402273F3'
$studioUrl = 'http://127.0.0.1:5555'
function Read-StudioState { try { Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json } catch { $null } }
function Test-StudioOwned($entry) {
    if (!$entry) { return $false }
    try {
        $process = Get-Process -Id $entry.id -ErrorAction Stop
        $details = Get-CimInstance Win32_Process -Filter ('ProcessId = {0}' -f [int]$entry.id)
        return ($process.ProcessName -eq 'node' -and $process.StartTime.ToUniversalTime().ToString('o') -eq $entry.startedUtc -and $details.CommandLine.Contains($entry.entryPoint) -and $details.CommandLine.Contains('studio'))
    } catch { return $false }
}
try {
    New-Item -ItemType Directory -Path $runtime -Force | Out-Null
    if ($Action -eq 'Stop') {
        $entry = Read-StudioState
        if (Test-StudioOwned $entry) { Stop-Process -Id $entry.id }
        $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
        if ($task.State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName }
        Write-Host 'Only the owned AyurSutra Prisma Studio process was stopped.'
        exit 0
    }
    if ($Action -eq 'Run') {
        $cli = Join-Path $projectRoot 'backend\node_modules\prisma\build\index.js'
        $child = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList ('"' + $cli + '" studio --hostname 127.0.0.1 --port 5555 --browser none') -WorkingDirectory (Join-Path $projectRoot 'backend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'studio.stdout.log') -RedirectStandardError (Join-Path $runtime 'studio.stderr.log') -PassThru
        @{ id = $child.Id; startedUtc = $child.StartTime.ToUniversalTime().ToString('o'); entryPoint = $cli } | ConvertTo-Json | Set-Content -LiteralPath $stateFile
        try { $child.WaitForExit(); exit $child.ExitCode } finally { if (Test-StudioOwned (Read-StudioState)) { Stop-Process -Id $child.Id -ErrorAction SilentlyContinue } }
    }
    $existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    if ($existing.State -ne 'Running') {
        if (Get-NetTCPConnection -LocalPort 5555 -State Listen -ErrorAction SilentlyContinue) { throw 'Port 5555 is already in use. No process was stopped.' }
        $user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
        $taskAction = New-ScheduledTaskAction -Execute (Get-Command wscript.exe).Source -Argument ('//B //Nologo "' + (Join-Path $projectRoot 'AYURSUTRA_STUDIO.vbs') + '"') -WorkingDirectory $projectRoot
        $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
        $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
        Register-ScheduledTask -TaskName $taskName -Action $taskAction -Principal $principal -Settings $settings -Description 'On-demand loopback Prisma Studio for AyurSutra. Stop when finished.' -Force | Out-Null
        Start-ScheduledTask -TaskName $taskName
    }
    $deadline = (Get-Date).AddSeconds(75)
    while ((Get-Date) -lt $deadline) {
        if (Test-StudioOwned (Read-StudioState)) {
            & curl.exe --silent --fail --noproxy '*' --max-time 3 $studioUrl | Out-Null
            if ($LASTEXITCODE -eq 0) {
                Write-Host ('Prisma Studio ready at ' + $studioUrl + '. Close it with STOP_PRISMA_STUDIO.bat.')
                if (!$NoBrowser) { Start-Process $studioUrl }
                exit 0
            }
        }
        Start-Sleep -Seconds 2
    }
    throw 'Studio did not reach readiness. Inspect .ayursutra-local/studio.stderr.log.'
} catch { Write-Error -Message $_.Exception.Message -ErrorAction Continue; exit 1 }
