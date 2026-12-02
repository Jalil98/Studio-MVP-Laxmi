# Studio Alur - pembuka folder server
# Dipanggil oleh browser lewat link studioalur:... dan membuka folder di File Explorer.
# Hanya membuka folder (atau menyorot file), tidak pernah menjalankan file.
param([string]$Url)

Add-Type -AssemblyName PresentationFramework

function Pesan($teks) {
  [System.Windows.MessageBox]::Show($teks, 'Studio Alur') | Out-Null
}

$path = $Url -replace '^studioalur:(//)?', ''
$path = [uri]::UnescapeDataString($path).Trim().TrimEnd('/')

if ($path -notmatch '^(\\\\|[A-Za-z]:\\)') {
  Pesan "Lokasi tidak valid:`n$path"
  exit 1
}

if (Test-Path -LiteralPath $path -PathType Container) {
  Start-Process explorer.exe -ArgumentList "`"$path`""
}
elseif (Test-Path -LiteralPath $path -PathType Leaf) {
  # Sorot file di dalam foldernya, tanpa membuka/menjalankan file
  Start-Process explorer.exe -ArgumentList "/select,`"$path`""
}
else {
  Pesan "Folder tidak ditemukan:`n$path`n`nPastikan PC ini terhubung ke jaringan kantor dan folder sudah dibuat di server."
  exit 1
}
