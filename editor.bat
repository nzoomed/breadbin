@echo off
rem Starts the C64 level editor with its Play button working (double-click this).
rem Keep the window that opens; close it when you are done.
title C64 level editor
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0editor\helper.ps1" %*
if errorlevel 1 pause
