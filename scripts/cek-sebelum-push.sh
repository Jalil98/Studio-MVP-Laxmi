#!/bin/sh
# STUDIO ALUR - Cek keamanan sebelum push ke GitHub (Mac/Linux)
# Jalankan dari folder repo:  sh scripts/cek-sebelum-push.sh
files=$(git ls-files --cached --others --exclude-standard) || { echo "Bukan folder git."; exit 1; }
masalah=0
lapor(){ echo "  - $1"; masalah=1; }
echo "$files" | grep -Eq '(^|/)config\.js$' && lapor "config.js ikut terlacak (git rm --cached web/config.js)"
echo "$files" | grep -Eq '(^|/)\.env' && lapor "File .env ikut terlacak"
for f in $files; do
  [ -f "$f" ] || continue
  case "$f" in *.png|*.jpg|*.jpeg|*.mp3|*.wav|*.zip|*.ico|*cek-sebelum-push*) continue;; esac
  grep -Eq 'eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}' "$f" && lapor "Kunci JWT Supabase di $f"
  grep -Eq 'sb_secret_[A-Za-z0-9_-]+' "$f" && lapor "Secret key Supabase di $f"
  grep -Eq '(^|[^0-9])(08|628)[0-9]{8,11}([^0-9]|$)' "$f" && lapor "Nomor HP di $f"
  grep -Eq '2@[A-Za-z0-9+/]{30,}' "$f" && lapor "Data kode QR WhatsApp di $f"
done
if [ $masalah -ne 0 ]; then echo "JANGAN PUSH DULU (lihat daftar di atas)."; exit 1; fi
echo "Aman: tidak ada kunci, token, atau nomor HP di file yang akan di-push."
