@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Play-R2-Closeout.ps1" %*
if errorlevel 1 pause
