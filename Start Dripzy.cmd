@echo off
setlocal
cd /d "%~dp0"
title Dripzy - Local development
set PORT=5180
set LOCAL_GATEWAY=off
set TEST_MODE=no
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
node scripts/launch.mjs
if errorlevel 1 goto failed
exit /b 0
:failed
echo Unable to start Dripzy. Check the messages above.
pause
exit /b 1
