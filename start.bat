@echo off
REM Double-click on Windows to install and start MUGSHOT.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
start "" http://localhost:8080
npm start
