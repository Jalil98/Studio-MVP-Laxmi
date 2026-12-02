#!/bin/sh
# Dipakai Netlify saat deploy: membuat web/config.js dari Environment variables,
# sehingga kunci tidak perlu disimpan di GitHub.
set -e
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_ANON_KEY" ]; then
  echo "GAGAL: isi SUPABASE_URL dan SUPABASE_ANON_KEY di Netlify > Site configuration > Environment variables" >&2
  exit 1
fi
case "$SUPABASE_ANON_KEY" in
  sb_secret_*) echo "GAGAL: yang diisi adalah SECRET key. Pakai anon/publishable key." >&2; exit 1 ;;
esac
printf "const SUPABASE_URL = '%s';\nconst SUPABASE_ANON_KEY = '%s';\n" "$SUPABASE_URL" "$SUPABASE_ANON_KEY" > web/config.js
echo "config.js dibuat."
