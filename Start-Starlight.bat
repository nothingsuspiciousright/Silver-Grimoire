@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22 or newer first. & pause & exit /b 1)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" 
if errorlevel 1 (echo Node.js 22 or newer is required. & pause & exit /b 1)
echo Starting Starlight - http://127.0.0.1:8787
if /i "%~1"=="--no-browser" (
  node scripts/launcher.mjs
  exit /b
)
if /i "%~1"=="--mobile" (
  node scripts/launcher.mjs --open --mobile
) else (
  node scripts/launcher.mjs --open
)
if errorlevel 1 pause
