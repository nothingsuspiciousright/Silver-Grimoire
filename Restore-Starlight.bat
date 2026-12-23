@echo off
setlocal
cd /d "%~dp0"
echo Close all Starlight servers. Restore creates a NEW directory only.
set /p "source=Full backup folder path (without quotes): "
set /p "target=New destination folder path (without quotes): "
if not defined source exit /b 1
if not defined target exit /b 1
node scripts/library-backup.mjs restore "%source%" "%target%"
set "result=%errorlevel%"
pause
exit /b %result%
