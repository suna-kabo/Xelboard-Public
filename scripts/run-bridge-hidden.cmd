@echo off
cd /d "%~dp0.."

if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%APPDATA%\npm;%PATH%"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"

for /d %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*") do call :prepend_py "%%~D"

call npm run sync:bridge
exit /b %errorlevel%

:prepend_py
if exist "%~1\python.exe" set "PATH=%~1;%~1\Scripts;%PATH%"
exit /b 0
