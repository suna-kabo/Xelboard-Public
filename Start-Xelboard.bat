@echo off
cd /d "%~dp0"
echo === Xelboard Local Launcher ===
echo.

if not exist "node_modules" (
  echo Installing dependencies (first run only)...
  call npm install
  if errorlevel 1 (
    echo.
    echo [ERROR] npm install failed. Make sure Node.js 20+ is installed.
    pause
    exit /b 1
  )
)

call node scripts\init-env.mjs
echo.
echo Starting Xelboard at http://localhost:3000
echo Default password (if newly initialized): xelboard
echo Keep this window open while using Xelboard.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"
call npm run dev
pause
