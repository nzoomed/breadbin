@echo off
rem Runs one test without PowerShell's "running scripts is disabled" error.
rem   tests\run.bat shoot            runs tests\shoot.ps1
rem   tests\run.bat measure -Ntsc    options go to the test
setlocal
set here=%~dp0
set name=%1
set args=
:more
shift
if "%~1"=="" goto go
set args=%args% %1
goto more
:go
powershell -NoProfile -ExecutionPolicy Bypass -File "%here%%name%.ps1" %args%
