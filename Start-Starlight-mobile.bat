@echo off
setlocal
cd /d "%~dp0"
call "%~dp0Start-Starlight.bat" --mobile
exit /b %errorlevel%
