@echo off
title Pemasang Studio Alur
echo.
echo  Memasang pembuka folder Studio Alur di PC ini...
echo.

set "TUJUAN=%LOCALAPPDATA%\StudioAlur"
if not exist "%TUJUAN%" mkdir "%TUJUAN%"

copy /Y "%~dp0buka-folder.ps1" "%TUJUAN%\buka-folder.ps1" >nul
if errorlevel 1 (
  echo  GAGAL: file buka-folder.ps1 tidak ditemukan.
  echo  Ekstrak dulu seluruh isi ZIP ke satu folder, lalu jalankan pasang.bat dari sana.
  echo.
  pause
  exit /b 1
)

reg add "HKCU\Software\Classes\studioalur" /ve /d "URL:Studio Alur" /f >nul
reg add "HKCU\Software\Classes\studioalur" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\studioalur\shell\open\command" /ve /d "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%TUJUAN%\buka-folder.ps1\" \"%%1\"" /f >nul

echo  Selesai. Link "Buka Folder" di Studio Alur sekarang bisa dipakai di PC ini.
echo  Saat pertama kali klik, browser akan bertanya. Centang "Selalu izinkan", lalu klik Buka.
echo.
pause
