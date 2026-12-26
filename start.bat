@echo off
chcp 65001 >nul
title all ai
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(Number(process.versions.node.split(String.fromCharCode(46))[0])>=22?0:1)"
if errorlevel 1 goto nonode

if exist ready\server.js goto run
echo Preparing all ai. The first run can take a few minutes.
call npm install --no-audit --no-fund
if errorlevel 1 goto failed

:run
node scripts\local.mjs
if errorlevel 1 goto failed
exit /b 0

:nonode
echo Node.js 22 or newer is required. Install the LTS version, then run this file again.
start "" https://nodejs.org
pause
exit /b 1

:failed
echo.
echo Something went wrong. Please copy the message above.
pause
exit /b 1
