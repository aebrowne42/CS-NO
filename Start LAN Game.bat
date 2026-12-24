@echo off
title CS NO multiplayer server
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed. Get it from https://nodejs.org & pause & exit /b)
node multiplayer\server.mjs --open
pause
