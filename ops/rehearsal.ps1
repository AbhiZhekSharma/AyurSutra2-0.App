param([ValidateSet('Build','Start','Restore','Check','Stop')][string]$Action = 'Check')
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$rehearsalFile = '.ayursutra-local/rehearsal.env'
if (!(Test-Path $rehearsalFile)) {
    if ($Action -ne 'Build') { throw 'Run the Build step first.' }
    New-Item -ItemType Directory -Force .ayursutra-local | Out-Null
    $keys = 'POSTGRES_PASSWORD','OWNER_PASSWORD','RUNTIME_PASSWORD','CSRF_SECRET','SYNTHETIC_PASSWORD'
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $lines = foreach ($key in $keys) {
            $bytes = New-Object byte[] 32
            $random.GetBytes($bytes)
            'REHEARSAL_' + $key + '=' + [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
        }
        [IO.File]::WriteAllLines([IO.Path]::GetFullPath($rehearsalFile), [string[]]$lines)
    } finally { $random.Dispose() }
}
function dc {
    docker compose --env-file $rehearsalFile -f compose.rehearsal.yml @args
    if ($LASTEXITCODE) { throw 'Rehearsal Compose command failed.' }
}
function sql([string]$user, [string]$database) {
    $input | docker compose --env-file $rehearsalFile -f compose.rehearsal.yml exec -T postgres psql -X -U $user -d $database -v ON_ERROR_STOP=1
    if ($LASTEXITCODE) { throw 'Rehearsal SQL failed.' }
}
function verifyPermissions([string]$database) {
    Get-Content ops/check-runtime.sql | sql postgres $database
}
function verifyBrowser([string]$mode = 'source') {
    node frontend/test/rehearsal.mjs $mode
    if ($LASTEXITCODE) { throw 'Browser rehearsal failed.' }
}
switch ($Action) {
    Build { dc --profile tools build }
    Start {
        $env:REHEARSAL_DATABASE = 'ayursutra_rehearsal'
        dc up -d --wait --wait-timeout 65 postgres
        dc run --rm tools npm run db:deploy
        Get-Content ops/grant-runtime.sql | sql ayursutra_owner $env:REHEARSAL_DATABASE
        $secret = Get-Content $rehearsalFile | Where-Object { $_.StartsWith('REHEARSAL_SYNTHETIC_PASSWORD=') }
        $env:BOOTSTRAP_ADMIN_EMAIL = 'admin@example.test'
        $env:BOOTSTRAP_ADMIN_PASSWORD = $secret.Split('=',2)[1]
        try { dc run --rm -e BOOTSTRAP_ADMIN_EMAIL -e BOOTSTRAP_ADMIN_PASSWORD tools node dist/scripts/provision.js }
        finally { Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL,Env:BOOTSTRAP_ADMIN_PASSWORD }
        dc up -d --no-build --wait --wait-timeout 65 api web
        dc cp web:/data/caddy/pki/authorities/local/root.crt .ayursutra-local/rehearsal-root.crt
        verifyPermissions $env:REHEARSAL_DATABASE
        verifyBrowser
    }
    Restore {
        $source = 'ayursutra_rehearsal'
        $target = 'ayursutra_rehearsal_restore'
        dc stop api
        dc exec -T postgres pg_dump -U postgres -Fc -d $source -f /tmp/ayursutra-rehearsal.dump
        dc exec -T postgres createdb -U postgres -O ayursutra_owner -T template0 $target
        dc exec -T postgres pg_restore -U postgres --role=ayursutra_owner --no-owner --no-acl --exit-on-error --single-transaction -d $target /tmp/ayursutra-rehearsal.dump
        dc exec -T postgres psql -X -U postgres -d $target -v ON_ERROR_STOP=1 -c "REVOKE ALL ON DATABASE $target FROM PUBLIC; GRANT CONNECT ON DATABASE $target TO ayursutra_api; REVOKE ALL ON SCHEMA public FROM PUBLIC;"
        Get-Content ops/grant-runtime.sql | sql ayursutra_owner $target
        $comparison = @'
SELECT 'migrations', count(*), md5(string_agg(migration_name || checksum, ',' ORDER BY migration_name)) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
UNION ALL SELECT 'users', count(*), md5(string_agg(id || email, ',' ORDER BY id)) FROM "User"
UNION ALL SELECT 'profiles', count(*), md5(string_agg("userId" || "displayName", ',' ORDER BY "userId")) FROM "PatientProfile"
UNION ALL SELECT 'audit', count(*), md5(string_agg(id || action::text, ',' ORDER BY id)) FROM "AuditLog";
'@
        $original = $comparison | docker compose --env-file $rehearsalFile -f compose.rehearsal.yml exec -T postgres psql -X -U postgres -d $source -At -v ON_ERROR_STOP=1
        $restored = $comparison | docker compose --env-file $rehearsalFile -f compose.rehearsal.yml exec -T postgres psql -X -U postgres -d $target -At -v ON_ERROR_STOP=1
        $migrationCount = @(Get-ChildItem backend/prisma/migrations -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'migration.sql') }).Count
        if (($original -join "`n") -ne ($restored -join "`n") -or -not ($original -match "^migrations\|$migrationCount\|")) {
            throw 'Database restore comparison failed.'
        }
        Write-Host "Matched $migrationCount migration checksums and synthetic user, profile and audit records."
        verifyPermissions $target
        $env:REHEARSAL_DATABASE = $target
        dc up -d --no-build --wait --wait-timeout 65 api web
        verifyBrowser 'restored'
    }
    Check { dc ps }
    Stop { dc stop }
}
