@echo off
rem Builds the game (build.ps1) without PowerShell's "running scripts is disabled" error.
rem   build.bat -Run          build the test level and start it in VICE
rem   build.bat -Shoot -Run   the test level with shooting on
rem Any build.ps1 option works the same way (see README.md).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build.ps1" %*
if errorlevel 1 pause
