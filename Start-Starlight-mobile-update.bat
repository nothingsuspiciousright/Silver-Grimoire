@echo off
setlocal
cd /d "%~dp0"
call "%~dp0Start-Starlight-update.bat" --mobile
exit /b %errorlevel%
