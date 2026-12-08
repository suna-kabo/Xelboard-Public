@echo off
cd /d "%~dp0"
echo === Xelboard Broker Sync (IBKR + Futu) ===
call npm run sync:brokers -- --broker=all
echo.
pause
