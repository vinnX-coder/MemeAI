@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.12 or newer first: https://nodejs.org/
  pause
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing MemeAI dependencies for the first time...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto failed
)
echo Building the Windows installer...
call npm run dist
if errorlevel 1 goto failed
echo.
echo Build complete. Look in the release folder for the MemeAI installer.
pause
exit /b 0
:failed
echo.
echo Build failed. Copy the error text and send it to ChatGPT.
pause
exit /b 1
