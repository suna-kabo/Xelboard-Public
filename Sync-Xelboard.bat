@echo off
cd /d "%~dp0"
echo === Xelboard Broker Sync (Futu OpenD + IBKR) ===
echo.

if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"

node -v >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found.
  echo Checked system PATH, "%ProgramFiles%\nodejs", and "%LOCALAPPDATA%\Programs\nodejs".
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

python --version >nul 2>&1
if errorlevel 1 (
  for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do (
    if exist "%%~D\python.exe" set "PATH=%%~D;%%~D\Scripts;%PATH%"
  )
)

python --version >nul 2>&1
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
