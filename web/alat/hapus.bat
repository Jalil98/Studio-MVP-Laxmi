@echo off
title Hapus Studio Alur
reg delete "HKCU\Software\Classes\studioalur" /f >nul 2>&1
if exist "%LOCALAPPDATA%\StudioAlur" rmdir /S /Q "%LOCALAPPDATA%\StudioAlur"
echo.
echo  Pembuka folder Studio Alur sudah dihapus dari PC ini.
echo.
pause
