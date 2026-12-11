@echo off
rem Starts Breadbin, the C64 game editor, with its Play button working (double-click this).
rem Keep the window that opens; close it when you are done.
title Breadbin
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0editor\helper.ps1" %*
if errorlevel 1 pause
