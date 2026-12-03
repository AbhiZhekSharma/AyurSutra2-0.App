@echo off
pushd "%~dp0backend"
node src\scripts\setup-demo.cjs
set "demo_result=%ERRORLEVEL%"
popd
if not "%demo_result%"=="0" exit /b %demo_result%
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $demoFile = Join-Path '%~dp0' '.ayursutra-local\demo-accounts.json'; $demoAcl = New-Object Security.AccessControl.FileSecurity; $demoAcl.SetAccessRuleProtection($true,$false); $demoIdentity = [Security.Principal.WindowsIdentity]::GetCurrent().User; $demoAcl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($demoIdentity,'FullControl','Allow'))); [IO.File]::SetAccessControl($demoFile,$demoAcl)"
exit /b %ERRORLEVEL%
