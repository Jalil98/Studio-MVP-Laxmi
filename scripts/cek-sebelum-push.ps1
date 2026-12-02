# ============================================================
# STUDIO ALUR - Cek keamanan sebelum push ke GitHub (Windows)
# Jalankan dari folder repo:  powershell -ExecutionPolicy Bypass -File scripts\cek-sebelum-push.ps1
# ============================================================
$ErrorActionPreference = 'Stop'
$masalah = @()

# Semua file yang akan ikut ke GitHub (terlacak + baru yang tidak di-.gitignore)
$files = git ls-files --cached --others --exclude-standard
if (-not $files) { Write-Host "Bukan folder git atau belum ada file." -ForegroundColor Yellow; exit 1 }

if ($files -match '(^|/)config\.js$') { $masalah += "config.js ikut terlacak. Jalankan: git rm --cached web/config.js" }
if ($files -match '(^|/)\.env') { $masalah += "File .env ikut terlacak." }

$pola = @{
  'Kunci JWT Supabase (anon/service)' = 'eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}'
  'Secret key Supabase'               = 'sb_secret_[A-Za-z0-9_-]+'
  'Kata service_role berisi nilai'    = 'service_role[^\n]{0,20}eyJ'
  'Nomor HP Indonesia'                = '(?<![0-9])(08|628)[0-9]{8,11}(?![0-9])'
  'Data kode QR WhatsApp'             = '2@[A-Za-z0-9+/]{30,}'
}
foreach ($f in $files) {
  if (-not (Test-Path $f)) { continue }
  if ($f -match '\.(png|jpe?g|mp3|wav|zip|ico)$') { continue }
  if ($f -match 'cek-sebelum-push') { continue }
  $isi = Get-Content -Raw -LiteralPath $f
  foreach ($nama in $pola.Keys) {
    if ($isi -match $pola[$nama]) { $masalah += "$nama ditemukan di: $f" }
  }
}

if ($masalah.Count -gt 0) {
  Write-Host "`nJANGAN PUSH DULU. Ditemukan:" -ForegroundColor Red
  $masalah | ForEach-Object { Write-Host " - $_" -ForegroundColor Red }
  exit 1
}
Write-Host "Aman: tidak ada kunci, token, atau nomor HP di file yang akan di-push." -ForegroundColor Green
