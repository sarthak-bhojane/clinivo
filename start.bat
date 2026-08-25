@echo off
setlocal

if exist "C:\Program Files\Git\bin\bash.exe" (
  "C:\Program Files\Git\bin\bash.exe" "%~dp0start.sh"
  exit /b %errorlevel%
)

where bash >nul 2>&1
if %errorlevel% equ 0 (
  bash "%~dp0start.sh"
  exit /b %errorlevel%
)

echo Bash was not found. Install Git for Windows or enable WSL, then run start.bat again.
pause
exit /b 1
