# Push ke GitHub dengan Aman

Panduan langkah demi langkah untuk Windows. Perintah dijalankan di **Git Bash**, **PowerShell**, atau **Anaconda Prompt** dari dalam folder `studio-alur`.

## 1. Sekali saja: siapkan Git

1. Pasang Git dari [git-scm.com](https://git-scm.com).
2. Kenalkan identitas Anda:

```bash
git config --global user.name "Nama Anda"
git config --global user.email "email-github-anda@contoh.com"
```

> Tips privasi: di GitHub, buka **Settings > Emails** lalu aktifkan **Keep my email addresses private**. Pakai alamat `...@users.noreply.github.com` yang ditampilkan di sana sebagai `user.email`, supaya email asli Anda tidak tercatat di riwayat commit.

## 2. Buat repositori di GitHub

1. Buka [github.com/new](https://github.com/new).
2. Isi nama, misalnya `studio-alur`.
3. Pilih **Private**.
4. **Jangan** centang "Add a README" (README sudah ada di folder ini).
5. Klik **Create repository**, lalu salin alamatnya, misalnya `https://github.com/akun-anda/studio-alur.git`.

## 3. Push pertama

```bash
cd studio-alur
git init
git branch -M main
git add .
```

**Periksa dulu sebelum commit:**

```bash
git status
```

Pastikan `web/config.js` **tidak** muncul di daftar. File itu harus tetap tidak terlacak karena tercantum di `.gitignore`.

Jalankan pemeriksa keamanan:

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\cek-sebelum-push.ps1
```

```bash
# Git Bash / Mac / Linux
sh scripts/cek-sebelum-push.sh
```

Lanjutkan hanya bila muncul **"Aman: tidak ada kunci, token, atau nomor HP ..."**.

```bash
git commit -m "Studio Alur v22: rilis awal"
git remote add origin https://github.com/akun-anda/studio-alur.git
git push -u origin main
```

Saat diminta login, ikuti jendela login GitHub yang muncul. Bila diminta password di terminal, pakai **Personal Access Token**, bukan password akun.

## 4. Push berikutnya (setiap ada perubahan)

```bash
git status                                   # lihat file yang berubah
sh scripts/cek-sebelum-push.sh               # atau versi .ps1 di Windows
git add .
git commit -m "Jelaskan perubahan singkat, cth: v23 tambah filter kategori"
git push
```

## 5. Bila tidak sengaja meng-commit file rahasia

**Belum di-push:**

```bash
git rm --cached web/config.js
git commit --amend --no-edit
```

**Sudah di-push:**

1. **Rotasi kunci atau token yang bocor lebih dulu** (lihat [SECURITY.md](../SECURITY.md) bagian 5). Anggap kunci itu sudah diketahui orang lain.
2. Hapus file dari pelacakan: `git rm --cached web/config.js`, lalu commit dan push.
3. Bila perlu membersihkan riwayat, gunakan [git filter-repo](https://github.com/newren/git-filter-repo) atau fitur bantuan GitHub. Langkah ini mengubah riwayat, jadi koordinasikan dulu dengan tim.

## Checklist singkat sebelum push

- [ ] Repositori berstatus **Private**
- [ ] `git status` tidak menampilkan `config.js` atau `.env`
- [ ] Pemeriksa keamanan menyatakan **Aman**
- [ ] Tidak ada nomor HP, token, atau password di README maupun komentar kode
- [ ] Tangkapan layar baru (bila ada) hanya berisi data contoh
