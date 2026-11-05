@echo off
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js not found. Install Node.js 22.13+ from https://nodejs.org/
  pause
  exit /b 1
)
start "Nimantran Studio Phase 2" cmd /k "node server.mjs"
timeout /t 2 /nobreak >nul
start "" "http://localhost:3000"
