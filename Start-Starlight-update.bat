@echo off
setlocal
cd /d "%~dp0"
where git >nul 2>&1 || (echo Install Git for Windows first. & pause & exit /b 1)
git rev-parse --is-inside-work-tree >nul 2>&1 || (echo Clone the repository with Git. A ZIP download cannot update. & pause & exit /b 1)
git symbolic-ref --quiet HEAD >nul 2>&1 || (echo Detached HEAD. Switch to a branch first. & pause & exit /b 1)
git diff --quiet || (echo Uncommitted tracked changes. Update stopped. & pause & exit /b 1)
git diff --cached --quiet || (echo Staged changes. Update stopped. & pause & exit /b 1)
echo Updating the current branch using fast-forward only...
git pull --ff-only
if errorlevel 1 (echo Update failed. No force reset was performed. & pause & exit /b 1)
git log -1 --oneline
call "%~dp0Start-Starlight.bat" "%~1"
exit /b %errorlevel%
