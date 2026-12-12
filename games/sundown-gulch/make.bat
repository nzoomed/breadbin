@echo off
rem Builds Sundown Gulch (see make.ps1). make.bat -Run also plays it in VICE.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0make.ps1" %*
if errorlevel 1 pause
