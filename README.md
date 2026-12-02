<div align="center">

<img src="web/img/laxmi-emas.png" alt="Logo" width="160">

# Studio Alur

**Aplikasi web manajemen alur foto produk untuk tim kreatif Laxmi Tailors**

Dari produk baru, pemotretan, editing, sampai terunggah ke media sosial dan tersimpan rapi di arsip folder, semuanya terpantau dalam satu papan.

![Versi](https://img.shields.io/badge/versi-v22-D4AF37)
![Frontend](https://img.shields.io/badge/frontend-HTML%20%2B%20JS%20murni-1E1A17)
![Backend](https://img.shields.io/badge/backend-Supabase-3ECF8E)
![Notifikasi](https://img.shields.io/badge/notifikasi-WhatsApp%20(Fonnte)-25D366)

</div>

<p align="center">
  <img src="docs/screenshots/02-login.png" alt="Halaman login Studio Alur" width="100%">
</p>

---

## Daftar Isi

1. [Fitur Utama](#fitur-utama)
2. [Tangkapan Layar](#tangkapan-layar)
3. [Alur Kerja dan Peran Tim](#alur-kerja-dan-peran-tim)
4. [Arsitektur](#arsitektur)
5. [Struktur Folder](#struktur-folder)
6. [Instalasi](#instalasi)
7. [Menjalankan di Komputer](#menjalankan-di-komputer)
8. [Deploy ke Netlify](#deploy-ke-netlify)
9. [Notifikasi WhatsApp](#notifikasi-whatsapp)
10. [Lokasi File di Server Kantor](#lokasi-file-di-server-kantor)
11. [Kustomisasi](#kustomisasi)
12. [Keamanan dan Data Pribadi](#keamanan-dan-data-pribadi)
13. [Mengatasi Masalah](#mengatasi-masalah)
14. [Riwayat Versi](#riwayat-versi)

---

## Fitur Utama

| Fitur | Keterangan |
|---|---|
| **Papan alur 5 tahap** | Belum Foto, Sudah Foto, Belum Edit, Sudah Edit / Belum Upload, Sudah Upload. Setiap kartu produk berpindah kolom sesuai progresnya. |
| **Tampilan per peran** | Admin, Tim Foto, Tim Edit, dan Tim Upload masing-masing hanya melihat kolom dan tombol yang relevan untuk tugasnya. |
| **Kode produk otomatis** | Setiap produk baru mendapat kode unik (FRM-001, FRM-002, dan seterusnya). |
| **Lokasi file di server kantor** | Foto asli resolusi penuh tetap di server kantor. Aplikasi hanya mencatat lokasi foldernya, lengkap dengan tombol **Buka Folder** dan **Salin**. |
| **Foto pratinjau ringan** | Foto yang diunggah ke aplikasi otomatis dikecilkan agar cepat dan hemat penyimpanan. |
| **Arsip folder bertingkat** | Produk yang sudah diunggah dipindahkan ke folder kategori, lalu bisa dikelompokkan lagi ke subfolder tanpa batas tingkat (cth. Gurkha / Gurkha Pleated / Warna Krem). |
| **Pencarian dan filter waktu** | Cari berdasarkan nama produk, kode, kategori, atau nama subfolder, dengan filter 7 hari, 30 hari, bulan ini, atau 3 bulan. |
| **Notifikasi WhatsApp otomatis** | Setiap produk berpindah tahap, tim berikutnya langsung mendapat pesan WA. Dikirim dari database, jadi token tidak pernah terlihat di browser. |
| **Realtime** | Perubahan oleh satu orang langsung tampil di perangkat anggota tim lainnya tanpa perlu memuat ulang. |
| **Halaman login interaktif** | Splash logo emas, watermark logo, dan maskot panda yang mengikuti cursor, menutup mata saat password diketik, dan berekspresi mengikuti suaranya saat diklik. |
| **Responsif** | Nyaman dipakai di laptop maupun HP. |

---

## Tangkapan Layar

> Semua tangkapan layar memakai **data contoh fiktif**. Tidak ada data asli tim maupun produk.

### Pembuka dan Login

| Splash logo | Login | Saat mengetik password |
|---|---|---|
| ![Splash](docs/screenshots/01-splash.png) | ![Login](docs/screenshots/02-login.png) | ![Panda menutup mata](docs/screenshots/03-login-password.png) |

### Papan Alur

**Admin** melihat seluruh tahap, statistik, form input produk baru, dan pengelolaan kategori.

![Papan alur admin](docs/screenshots/04-papan-alur-admin.png)

**Tim Foto** hanya melihat tahap yang menjadi tugasnya.

![Papan tim foto](docs/screenshots/05-papan-tim-foto.png)

### Detail Produk per Peran

| Tim Foto: isi hasil pemotretan | Tim Edit: buka foto mentah dari server |
|---|---|
| ![Detail tim foto](docs/screenshots/06-detail-tim-foto.png) | ![Detail tim edit](docs/screenshots/07-detail-tim-edit.png) |

### Arsip Folder dan Subfolder

| Daftar folder kategori | Isi folder dan subfolder |
|---|---|
| ![Arsip folder](docs/screenshots/08-arsip-folder.png) | ![Subfolder](docs/screenshots/09-arsip-subfolder.png) |

| Subfolder bertingkat | Pencarian lintas folder |
|---|---|
| ![Subfolder bertingkat](docs/screenshots/10-subfolder-bertingkat.png) | ![Pencarian](docs/screenshots/11-pencarian-arsip.png) |

### Tampilan HP

<p>
  <img src="docs/screenshots/12-hp-login.png" alt="Login di HP" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/13-hp-papan.png" alt="Papan di HP" width="260">
</p>

---

## Alur Kerja dan Peran Tim

```mermaid
flowchart LR
    A([Admin<br/>input produk]) --> B[Belum Foto]
    B -->|Tim Foto memotret,<br/>simpan di server| C[Sudah Foto]
    C -->|Kirim ke Tim Edit| D[Belum Edit]
    D -->|Tim Edit mengedit| E[Sudah Edit /<br/>Belum Upload]
    E -->|Tim Upload memposting,<br/>isi link| F[Sudah Upload]
    F -->|Pindahkan ke folder| G[(Arsip Folder<br/>+ subfolder)]
```

| Peran | Melihat kolom | Yang bisa dilakukan | Menerima WA saat |
|---|---|---|---|
| **Admin** | Semua tahap | Input produk, kelola kategori, ubah data dan status, hapus produk, kelola arsip | Produk sudah diunggah |
| **Tim Foto** | Belum Foto, Sudah Foto | Isi lokasi foto di server, unggah pratinjau, kirim ke Tim Edit | Ada produk baru |
| **Tim Edit** | Belum Edit, Sudah Edit | Buka foto mentah, isi lokasi hasil edit | Produk siap diedit |
| **Tim Upload** | Belum Upload, Sudah Upload | Isi link Instagram/TikTok/Facebook/Website, arsipkan, kelola subfolder | Hasil edit siap diunggah |

Batasan setiap peran **dijaga oleh database**, bukan hanya oleh tampilan. Contohnya, Tim Foto tidak bisa mengubah produk yang sudah berada di tahap edit, walaupun mencoba lewat cara lain di luar aplikasi.

---

## Arsitektur

```mermaid
flowchart TB
    subgraph Browser["Browser tim (laptop / HP)"]
        UI["index.html + app.js + styles.css"]
    end
    subgraph Supabase
        AUTH[Auth: login]
        DB[(Postgres + RLS<br/>profiles, produk,<br/>kategori, folder)]
        ST[Storage:<br/>foto pratinjau]
        RT[Realtime]
        NET[pg_net]
    end
    FONNTE[Fonnte API] --> WA[(WhatsApp tim)]
    SRV[(Server / NAS kantor<br/>file foto asli)]

    UI <--> AUTH
    UI <--> DB
    UI --> ST
    RT --> UI
    DB -- trigger saat status berubah --> NET --> FONNTE
    UI -. tombol Buka Folder<br/>lewat pemasang Windows .-> SRV
```

- **Tanpa server sendiri:** frontend berupa file statis (HTML, CSS, JS murni tanpa build). Semua data dan aturan akses ada di Supabase.
- **Foto asli tidak diunggah ke internet.** File resolusi penuh tetap di server kantor. Yang disimpan di Supabase hanya pratinjau kecil.
- **Notifikasi dikirim dari database** (trigger + `pg_net`), sehingga token Fonnte tidak pernah dikirim ke browser.

---

## Struktur Folder

```
studio-alur/
├── web/                         # Yang dipublikasikan (Netlify publish = web)
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   ├── config.example.js        # Contoh konfigurasi; salin jadi config.js
│   ├── _headers                 # Header keamanan Netlify
│   ├── img/                     # Logo
│   ├── suara/panda.mp3          # Suara maskot
│   └── alat/                    # Pemasang "Buka Folder" untuk PC Windows
├── sql/                         # Dijalankan berurutan di Supabase SQL Editor
│   ├── 00-skema-dasar.sql       # Khusus instalasi baru
│   ├── 01-izin-produk.sql       # Batas akses per peran
│   ├── 02-notifikasi-wa.sql     # Notifikasi WhatsApp via Fonnte
│   ├── 03-diagnosa-wa.sql       # Pengirim WA dengan pesan diagnosa
│   └── 04-subfolder-arsip.sql   # Subfolder bertingkat
├── scripts/
│   ├── buat-config.sh           # Dipakai Netlify: membuat config.js dari env
│   ├── cek-sebelum-push.ps1     # Pemeriksa keamanan sebelum push (Windows)
│   └── cek-sebelum-push.sh      # Pemeriksa keamanan sebelum push (Mac/Linux)
├── docs/
│   ├── screenshots/
│   └── PUSH-KE-GITHUB.md
├── netlify.toml
├── SECURITY.md
├── .gitignore
└── README.md
```

---

## Instalasi

### 1. Siapkan project Supabase

1. Buat project di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, lalu jalankan file di folder `sql/` **berurutan**:

| File | Jalankan bila | Fungsi |
|---|---|---|
| `00-skema-dasar.sql` | **Hanya** instalasi baru | Tabel profiles, kategori, produk, kode otomatis, bucket foto, RLS, realtime |
| `01-izin-produk.sql` | Selalu | Membatasi kolom dan status yang boleh diubah tiap peran |
| `02-notifikasi-wa.sql` | Ingin notifikasi WA | Kolom nomor WA, penyimpanan token rahasia, trigger notifikasi |
| `03-diagnosa-wa.sql` | Setelah file 02 | Pengirim WA yang menampilkan penyebab bila gagal |
| `04-subfolder-arsip.sql` | Selalu | Tabel folder bertingkat dan izinnya |

Semua file aman dijalankan ulang. Untuk database yang **sudah berjalan**, lewati file `00`.

### 2. Buat akun tim

1. **Authentication > Users > Add user**. Pakai email berformat `username@studioalur.app` dan password yang kuat dan berbeda untuk tiap orang. Di aplikasi, cukup ketik `username`.
2. Daftarkan profil dan perannya di SQL Editor:

```sql
insert into public.profiles (id, nama, role)
select id, 'Nama Tampil', 'foto'   -- admin | foto | edit | upload
from auth.users where email = 'username@studioalur.app';
```

### 3. Isi konfigurasi aplikasi

Salin `web/config.example.js` menjadi `web/config.js`, lalu isi dari **Project Settings > API**:

```js
const SUPABASE_URL = 'https://ID-PROJECT-ANDA.supabase.co';
const SUPABASE_ANON_KEY = 'anon / publishable key';
```

> `config.js` sudah tercantum di `.gitignore`, jadi tidak akan ikut ter-push. **Jangan pernah** memakai `service_role` / secret key di frontend.

---

## Menjalankan di Komputer

Aplikasi harus dibuka lewat server lokal, bukan dengan klik dua kali file `index.html`.

```bash
cd web
python -m http.server 8000
```

Lalu buka **http://localhost:8000**. Hentikan dengan `Ctrl + C`.

> **Akses dari komputer lain di jaringan kantor:** jalankan `python -m http.server 8000 --bind 0.0.0.0`, lalu buka `http://<IP-komputer>:8000`. IP bisa dilihat lewat perintah `ipconfig`.

---

## Deploy ke Netlify

1. Hubungkan repositori GitHub ke Netlify (**Add new site > Import an existing project**).
2. Pengaturan build sudah ada di `netlify.toml`:
   - **Publish directory:** `web`. Folder `sql/`, `docs/`, dan `scripts/` **tidak** ikut tampil di internet.
   - **Build command:** `sh scripts/buat-config.sh`. Perintah ini membuat `config.js` dari environment variables.
3. Isi **Site configuration > Environment variables**:

| Key | Nilai |
|---|---|
| `SUPABASE_URL` | `https://ID-PROJECT-ANDA.supabase.co` |
| `SUPABASE_ANON_KEY` | anon / publishable key |

4. Deploy. Bila salah satu variabel kosong atau yang diisi ternyata secret key, build akan sengaja gagal dengan pesan yang jelas.

Setiap pembaruan, naikkan versi di `app.js` (`VERSI_APP`) dan parameter `?v=` di `index.html`, supaya browser tim mengambil file terbaru.

---

## Notifikasi WhatsApp

Notifikasi dikirim lewat [Fonnte](https://fonnte.com). Paket gratisnya mendapat kuota pesan bulanan, yang cukup untuk notifikasi internal.

| Kejadian | Dikirim ke | Isi tambahan |
|---|---|---|
| Admin menambah produk baru | Tim Foto | Kode, nama, kategori, jumlah |
| Produk dikirim ke Tim Edit | Tim Edit | Lokasi foto mentah di server |
| Selesai diedit | Tim Upload | Lokasi hasil edit di server |
| Sudah diunggah | Admin | Link postingan |

Contoh pesan:

```
🔔 *Produk Baru - Siap Difoto*

Kode: FRM-021
Nama: Jas Wol Navy
Kategori: Jas
Jumlah: 2 pcs

Silakan difoto, lalu isi hasilnya di papan *Belum Foto*.
Dikirim oleh: Admin Demo
Buka Studio Alur: https://alamat-aplikasi-anda
```

### Menyiapkan

1. Daftar di Fonnte, lalu **Add Device** dengan **satu nomor khusus pengirim**. Pakai nomor kantor, bukan nomor pribadi dan bukan nomor penerima.
2. **Connect**, lalu scan QR dari HP pengirim (**WhatsApp > Setelan > Perangkat Tertaut > Tautkan Perangkat**).
3. Klik tombol **Token** pada device, lalu simpan token langsung di SQL Editor. Jangan menulisnya di file atau chat:

```sql
insert into private.pengaturan (kunci, nilai) values ('fonnte_token', 'TOKEN_DEVICE_ANDA')
on conflict (kunci) do update set nilai = excluded.nilai;

update private.pengaturan set nilai = 'https://alamat-aplikasi-anda' where kunci = 'link_aplikasi';

update public.profiles set wa = '08xxxxxxxxxx' where nama = 'Nama Tampil';
```

4. Uji kirim: `select private.tes_wa('08xxxxxxxxxx');`

Kalau gagal, fungsi uji itu akan menampilkan penyebabnya. Lihat juga [Mengatasi Masalah](#mengatasi-masalah).

---

## Lokasi File di Server Kantor

Foto asli disimpan di folder sharing kantor. Aplikasi mencatat lokasinya, dan tombol **Isi otomatis** membuat lokasi rapi dengan pola:

```
<SERVER_ROOT>\<Kategori>\<Kode Produk>          ← foto mentah
<SERVER_ROOT>\<Kategori>\<Kode Produk>\Edit     ← hasil edit
```

Atur `SERVER_ROOT` di baris awal `web/app.js`. Di dalam tanda kutip, setiap `\` ditulis dua kali:

```js
const SERVER_ROOT = '\\\\NAMA-SERVER\\Foto Produk';
```

### Tombol "Buka Folder" (khusus PC Windows)

Browser memblokir link `file://` dari situs internet, jadi Studio Alur memakai link khusus `studioalur:`. Agar link itu bisa membuka File Explorer, pasang sekali di tiap PC:

1. Unduh `alat/pemasang-studio-alur.zip`. Link-nya juga ada di detail produk.
2. Ekstrak, lalu jalankan `pasang.bat`. Tidak perlu akses admin.
3. Saat pertama kali diklik, izinkan browser membuka aplikasi.

Pemasang ini **hanya membuka folder**. Kalau link mengarah ke sebuah file, file itu hanya disorot dan tidak dijalankan. Untuk mencabut pemasangan, jalankan `hapus.bat`.

---

## Kustomisasi

| Yang diubah | Lokasi |
|---|---|
| Suara maskot | Ganti `web/suara/panda.mp3`. Ekspresi panda otomatis menyesuaikan bentuk suara yang baru. |
| Kepekatan watermark logo | `web/styles.css`, bagian "watermark logo Laxmi emas": angka `.09` (lebih kecil = lebih samar) |
| Folder induk server | `SERVER_ROOT` di `web/app.js` |
| Link aplikasi di pesan WA | `private.pengaturan` dengan kunci `link_aplikasi` |
| Daftar kategori | Panel **Kelola Kategori** (Admin) |

---

## Keamanan dan Data Pribadi

Ringkasan di bawah ini. Rincian lengkap ada di **[SECURITY.md](SECURITY.md)**, dan langkah push yang aman ada di **[docs/PUSH-KE-GITHUB.md](docs/PUSH-KE-GITHUB.md)**.

- **Tidak ada kunci atau token di repositori.** `config.js` diabaikan Git. Di Netlify, file itu dibuat dari environment variables saat deploy.
- **Token Fonnte disimpan di skema `private`** di database. Skema ini tidak bisa diakses dari aplikasi maupun browser.
- **Row Level Security aktif di semua tabel.** Setiap user hanya bisa membaca profilnya sendiri, sehingga nomor WA anggota tim tidak saling terlihat.
- **Batas tiap peran dijaga oleh trigger database**, bukan hanya oleh tampilan.
- **Hanya folder `web/` yang dipublikasikan.** File SQL dan dokumentasi tidak bisa diakses lewat URL aplikasi.
- **Pemeriksa otomatis sebelum push** (`scripts/cek-sebelum-push`) menolak push bila menemukan kunci Supabase, secret key, data kode QR WhatsApp, atau nomor HP.

---

## Mengatasi Masalah

| Gejala | Penyebab | Solusi |
|---|---|---|
| Tampilan masih versi lama | Cache browser | Tekan `Ctrl + Shift + R`. Pastikan `?v=` di `index.html` sudah dinaikkan. |
| Login: "Tidak bisa terhubung ke Supabase" | `SUPABASE_URL` salah / internet | Periksa `config.js` |
| Login: "Anon key tidak cocok" | Key dari project lain | Ambil ulang dari Project Settings > API |
| Papan kosong, muncul banner "Gagal memuat" | SQL pembaruan belum dijalankan | Jalankan file di `sql/` sesuai urutan |
| "Could not find the table 'public.folder' in the schema cache" | File 04 belum dijalankan, atau cache skema belum diperbarui | Jalankan `04-subfolder-arsip.sql`, lalu `notify pgrst, 'reload schema';` |
| "Role upload tidak berwenang ..." | Aturan izin versi lama | Jalankan ulang `01-izin-produk.sql` dan `04-subfolder-arsip.sql` |
| Upload foto: "Failed to fetch" | File terlalu besar / koneksi putus | Simpan file asli di server; unggah pratinjau saja |
| WA tidak masuk, `tes_wa` berisi "Token berisi data kode QR" | Yang ditempel isi QR, bukan token | Salin dari tombol **Token** di dashboard Fonnte |
| Balasan Fonnte "invalid token" | Token salah / milik device yang sudah dihapus | Ambil token dari device yang aktif |
| Balasan Fonnte "disconnected device" | HP pengirim belum/terputus tertaut | **Connect** ulang dan scan QR |
| Tombol "Buka Folder" tidak merespons | Pemasang belum dijalankan di PC itu | Jalankan `pasang.bat` |

Untuk melihat balasan Fonnte terbaru:

```sql
select id, created, content from net._http_response order by id desc limit 3;
```

---

## Riwayat Versi

| Versi | Perubahan utama |
|---|---|
| v7 | Arsip folder per kategori, pencarian, filter waktu, kelola kategori |
| v9 | Lokasi file di server kantor menggantikan link Google Drive; foto pratinjau dikompres |
| v10 | Link **Buka Folder** + pemasang Windows |
| v11 | Perbaikan izin Tim Upload memindahkan ke arsip; kategori di panel bisa diklik |
| v12 - v14 | Maskot di halaman login, bisa diklik dan bersuara |
| v15 | Notifikasi WhatsApp dipindahkan ke database (token aman) |
| v17 - v19 | Splash logo, watermark logo emas |
| v21 | Maskot panda dengan ekspresi mengikuti suara |
| v22 | Subfolder bertingkat di arsip |

---

## Lisensi

Hak cipta © Laxmi Tailors. Seluruh hak dilindungi. Kode ini untuk penggunaan internal dan tidak untuk didistribusikan ulang tanpa izin. Logo dan identitas merek Laxmi bukan bagian dari lisensi kode.
