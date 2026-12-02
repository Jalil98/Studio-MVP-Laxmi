# Keamanan Studio Alur

Dokumen ini menjelaskan apa saja yang dirahasiakan, bagaimana data pribadi tim dilindungi, dan apa yang harus dilakukan bila terjadi kebocoran.

## 1. Yang TIDAK BOLEH masuk GitHub

| Jenis | Contoh | Disimpan di mana |
|---|---|---|
| Konfigurasi Supabase | `web/config.js` | Hanya di komputer lokal, dan di Netlify Environment variables |
| Secret / service_role key Supabase | `sb_secret_...`, JWT berperan `service_role` | **Tidak pernah dipakai** di aplikasi ini |
| Token Fonnte | teks pendek dari tombol Token | Tabel `private.pengaturan` di database |
| Password akun tim | | Supabase Auth (terenkripsi) |
| Nomor WhatsApp tim | | Kolom `profiles.wa` di database |
| Ekspor data / cadangan | `*.csv`, `*.dump` | Penyimpanan internal kantor |

Semua pola file di atas sudah tercantum di `.gitignore`.

## 2. Perlindungan yang sudah diterapkan

**Kunci di frontend**
- Aplikasi hanya memakai **anon / publishable key**. Key ini memang dirancang untuk berada di browser, tapi tetap tidak disimpan di repositori.
- Keamanan data bertumpu pada **Row Level Security (RLS)**, bukan pada kerahasiaan anon key. Siapa pun yang tidak login tidak bisa membaca data apa pun.
- `scripts/buat-config.sh` menolak build bila yang diisi ternyata secret key.

**Database**
- RLS aktif di tabel `profiles`, `kategori`, `produk`, dan `folder`.
- `profiles`: setiap user hanya bisa membaca **profilnya sendiri**. Nomor WA dan peran anggota lain tidak terlihat.
- `produk`: hanya Admin yang bisa menambah dan menghapus. Perubahan per peran dibatasi trigger `cek_izin_produk` (kolom dan status yang boleh diubah).
- `folder`: semua user login bisa melihat; hanya Admin dan Tim Upload yang bisa mengelola.
- Token Fonnte ada di skema `private`. Hak aksesnya dicabut dari `anon` dan `authenticated`, sehingga tidak bisa dibaca lewat API Supabase.
- Pengiriman WA dilakukan oleh fungsi database (`security definer`). Browser tidak pernah menyentuh token.

**Hosting**
- Netlify hanya mempublikasikan folder `web/`. File SQL, dokumentasi, dan skrip tidak bisa diakses lewat URL.
- `web/_headers` menambahkan header keamanan: anti-clickjacking (`X-Frame-Options: DENY`), `nosniff`, `Referrer-Policy`, dan HSTS.

**Komputer kantor**
- Pemasang "Buka Folder" hanya membuka folder di File Explorer. File tidak pernah dijalankan, dan alamat yang bukan folder jaringan atau drive akan ditolak.

## 3. Pengaturan GitHub yang disarankan

1. Buat repositori sebagai **Private**.
2. Aktifkan **2FA** di akun GitHub semua anggota yang punya akses.
3. **Settings > Code security > Secret scanning** dan **Push protection**: aktifkan bila tersedia untuk akun Anda.
4. Beri akses hanya kepada yang perlu. Gunakan peran **Read** untuk yang tidak mengubah kode.
5. Jalankan `scripts/cek-sebelum-push` sebelum setiap push (lihat [docs/PUSH-KE-GITHUB.md](docs/PUSH-KE-GITHUB.md)).

## 4. Kebiasaan aman tim

- Password akun Studio Alur minimal 8 karakter dan **berbeda untuk tiap orang**. Jangan berbagi akun.
- Token Fonnte dan kunci Supabase **jangan ditempel di chat, grup WA, email, atau dokumen**. Langsung tempel di SQL Editor atau Netlify.
- Nomor pengirim WA sebaiknya nomor khusus kantor, bukan nomor pribadi.
- Hapus akun anggota yang keluar: **Authentication > Users > Delete user**. Profilnya ikut terhapus otomatis.

## 5. Bila terjadi kebocoran

| Yang bocor | Langkah |
|---|---|
| Token Fonnte | Dashboard Fonnte > Device > buat token baru, lalu perbarui `private.pengaturan`. Token lama otomatis tidak berlaku. |
| Anon key Supabase | Project Settings > API > rotasi key, lalu perbarui Netlify env dan `config.js` lokal. |
| Secret / service_role key | **Segera rotasi** di Supabase. Periksa log Supabase untuk aktivitas mencurigakan. |
| Password akun tim | Reset password akun tersebut di Authentication > Users. |
| File rahasia ter-push ke GitHub | Rotasi kunci yang bocor **lebih dulu**. Menghapus file dari riwayat Git saja tidak cukup, karena salinannya mungkin sudah terambil. Setelah itu baru bersihkan riwayat. |

> Catatan: token Fonnte yang dipakai saat pengembangan sempat ditulis di percakapan. Disarankan membuat token baru di dashboard Fonnte, lalu memperbaruinya di database.

## 6. Melaporkan celah keamanan

Laporkan langsung kepada pengelola repositori secara pribadi. Jangan membuat Issue publik yang berisi detail celah.
