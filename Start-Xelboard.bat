@echo off
cd /d "%~dp0"
echo === Xelboard Local Launcher ===
echo.

if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"

node -v >nul 2>&1
if not errorlevel 1 goto :node_ok
echo [ERROR] Node.js was not found.
echo Download and install Node.js LTS from: https://nodejs.org
pause
exit /b 1

:node_ok
if exist "node_modules" goto :deps_ok
echo Installing dependencies - first run only...
call npm install
if errorlevel 1 (
  echo.
  echo [ERROR] npm install failed. Make sure Node.js 20+ is installed.
  pause
  exit /b 1
)

:deps_ok
call node scripts\init-env.mjs
echo.
echo Starting Xelboard at http://localhost:3000
echo Default password if newly initialized: xelboard
echo Keep this window open while using Xelboard.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
call npm run dev
pause
