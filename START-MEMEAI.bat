@echo off
setlocal
cd /d "%~dp0"

echo.
echo  MemeAI v0.2.1 - Desktop Prototype
echo  --------------------------------

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  echo Install Node.js 22.12 or newer from https://nodejs.org/ and then run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Reinstall Node.js and make sure npm is included.
  pause
  exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo Installing MemeAI dependencies for the first time. This needs an internet connection.
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo Dependency installation failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
) else (
  echo Existing dependencies found - skipping reinstall.
)

echo.
echo Starting MemeAI...
call npm run dev
pause
