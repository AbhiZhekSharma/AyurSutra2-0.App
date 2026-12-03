@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0AYURSUTRA_LOCAL.ps1" -Action Status
exit /b %ERRORLEVEL%
