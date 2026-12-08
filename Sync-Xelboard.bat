@echo off
cd /d "c:\Users\user\Journal"
echo === Xelboard Broker Sync (IBKR + Futu) ===
call npm run sync:brokers -- --broker=all
echo.
pause
