@echo off
cd /d "%~dp0.."

if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%PATH%;%ProgramFiles%\nodejs;%APPDATA%\npm"
if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "PATH=%PATH%;%ProgramFiles(x86)%\nodejs"
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "PATH=%PATH%;%LOCALAPPDATA%\Programs\nodejs"

for /f "delims=" %%D in ('dir /b /ad /o-n "%LOCALAPPDATA%\Programs\Python\Python3*" 2^>nul') do call :append_py "%LOCALAPPDATA%\Programs\Python\%%D"

call npm run sync:bridge
exit /b %errorlevel%

:append_py
if exist "%~1\python.exe" set "PATH=%PATH%;%~1;%~1\Scripts"
exit /b 0
