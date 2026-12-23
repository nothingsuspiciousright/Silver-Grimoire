@echo off
setlocal
cd /d "%~dp0"
echo Close all Starlight servers before making a backup.
pause
where node >nul 2>&1 || (echo Install Node.js 22 or newer. & pause & exit /b 1)
node scripts/library-backup.mjs backup
set "result=%errorlevel%"
pause
exit /b %result%
