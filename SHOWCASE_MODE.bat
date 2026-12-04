@echo off
setlocal
call "%~dp0START_AYURSUTRA.bat" %*
set "AYURSUTRA_EXIT=%ERRORLEVEL%"
if not "%AYURSUTRA_EXIT%"=="0" (
  echo.
  echo AyurSutra could not reach readiness. Check Docker Desktop and run CHECK_STATUS.bat.
  echo Supervisor log: "%~dp0.ayursutra-local\supervisor.log"
  if "%~1"=="" pause
)
exit /b %AYURSUTRA_EXIT%
