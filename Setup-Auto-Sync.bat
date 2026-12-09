@echo off
cd /d "%~dp0"
echo === Xelboard One-Time Auto-Sync Setup ===
echo.

if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"

node -v >nul 2>&1
if not errorlevel 1 goto :node_ok
echo [ERROR] Node.js was not found.
echo Checked system PATH, "%ProgramFiles%\nodejs", and "%LOCALAPPDATA%\Programs\nodejs".
echo Download and install Node.js LTS from: https://nodejs.org
pause
exit /b 1

:node_ok
if /I "%~1"=="--uninstall" (
  call node scripts\install-sync-startup.mjs --uninstall
  pause
  exit /b %errorlevel%
)

if exist "node_modules" goto :deps_ok
echo Installing Node dependencies - first run only...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed.
  pause
  exit /b 1
)

:deps_ok
call node scripts\init-env.mjs

python --version >nul 2>&1
if not errorlevel 1 goto :python_ready
for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do call :prepend_py "%%~D"

:python_ready
python --version >nul 2>&1
if errorlevel 1 (
  echo [WARN] Python was not found in PATH - required for Futu OpenD sync.
  echo Download Python from: https://www.python.org/downloads/
  echo IMPORTANT: Check "Add python.exe to PATH" during installation.
  echo Continuing with IBKR check and background agent setup...
  goto :after_python
)

python -c "import futu" >nul 2>&1
if not errorlevel 1 goto :after_python
echo Installing futu-api Python package - first run only...
python -m pip install futu-api

:after_python
echo.
echo [1/2] Installing silent Windows Startup sync agent...
call node scripts\install-sync-startup.mjs

echo.
echo [2/2] Running initial broker sync...
call npm run sync:brokers -- --broker=all

echo.
echo ================================================================
echo Setup complete! You do NOT need to run this file again.
echo Just click "Refresh" on your Xelboard website anytime to sync Futu.
echo To remove Windows startup auto-sync: Setup-Auto-Sync.bat --uninstall
echo ================================================================
echo.
pause
exit /b 0

:prepend_py
if exist "%~1\python.exe" set "PATH=%~1;%~1\Scripts;%PATH%"
exit /b 0
