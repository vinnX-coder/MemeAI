@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "REPO_URL=https://github.com/vinnX-coder/MemeAI.git"
set "RELEASE_TAG=v0.2.2"

echo.
echo  MemeAI - First GitHub Release Setup
echo -----------------------------------
echo This will publish the SOURCE CODE to the PUBLIC repository:
echo %REPO_URL%
echo.
echo Repository: MemeAI
echo Owner: vinnX-coder
echo Visibility: Public
echo.
echo The repository has already been created. Continuing with the upload.
echo Do not add a README, license or .gitignore on GitHub before this first push.
echo.
pause

where git >nul 2>nul
if errorlevel 1 (
  echo Git was not found. Install Git for Windows from https://git-scm.com/download/win
  pause
  exit /b 1
)

if not exist ".git" git init
if errorlevel 1 goto failed

git branch -M main
if errorlevel 1 goto failed

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  git remote add origin "%REPO_URL%"
) else (
  git remote set-url origin "%REPO_URL%"
)
if errorlevel 1 goto failed

rem Set a repository-local commit identity only when Git has none configured.
git config user.name >nul 2>nul
if errorlevel 1 git config user.name "MemeAI Founder"
git config user.email >nul 2>nul
if errorlevel 1 git config user.email "366596165+vinnX-coder@users.noreply.github.com"

 git add -A
if errorlevel 1 goto failed

git commit -m "MemeAI v0.2.2 - in-app updater"
if errorlevel 1 (
  echo.
  echo No new commit was created. If Git says nothing to commit, continuing with the existing commit.
  git rev-parse --verify HEAD >nul 2>nul
  if errorlevel 1 goto failed
)

git push -u origin main
if errorlevel 1 goto failed

git rev-parse -q --verify "refs/tags/%RELEASE_TAG%" >nul 2>nul
if errorlevel 1 (
  git tag -a "%RELEASE_TAG%" -m "MemeAI %RELEASE_TAG%"
  if errorlevel 1 goto failed
) else (
  echo Release tag %RELEASE_TAG% already exists locally; leaving it unchanged.
)

git push origin "%RELEASE_TAG%"
if errorlevel 1 goto failed

echo.
echo Source pushed. GitHub Actions should now build the Windows setup and publish a release.
echo Check: https://github.com/vinnX-coder/MemeAI/actions
echo Releases: https://github.com/vinnX-coder/MemeAI/releases
echo.
pause
exit /b 0

:failed
echo.
echo Publishing failed. Check the message above, GitHub access, and Git installation.
echo Do not send passwords, recovery codes or personal access tokens in chat.
echo.
pause
exit /b 1
