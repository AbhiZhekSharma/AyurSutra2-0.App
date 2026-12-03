@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0AYURSUTRA_STUDIO.ps1" -Action Start %*
exit /b %ERRORLEVEL%
