@echo off
cd /d "%~dp0"
echo === Xelboard Broker Sync (Futu OpenD + IBKR) ===
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed.
  echo Download and install Node.js LTS from: https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing Node dependencies (first run only)...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

call node scripts\init-env.mjs

where python >nul 2>&1
if errorlevel 1 (
  echo [WARN] Python was not found in PATH — required for Futu OpenD sync.
  echo Download Python from: https://www.python.org/downloads/
  echo IMPORTANT: Check "Add python.exe to PATH" during installation.
  echo Continuing with IBKR check only...
) else (
  python -c "import futu" >nul 2>&1
  if errorlevel 1 (
    echo Installing futu-api Python package (first run only)...
    python -m pip install futu-api
  )
)

echo.
call npm run sync:brokers -- --broker=all
echo.
pause
