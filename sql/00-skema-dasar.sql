-- ============================================================
-- STUDIO ALUR - Skema dasar (KHUSUS INSTALASI BARU)
-- Membuat tabel profiles, kategori, produk, penyimpanan foto,
-- aturan akses (RLS), dan realtime.
--
-- PERHATIAN: jangan dijalankan di database yang sudah dipakai.
-- Untuk database yang sudah berjalan, cukup jalankan file 01-04.
-- ============================================================

-- 1) Profil pengguna: satu baris per akun login
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nama       text not null,
  role       text not null check (role in ('admin', 'foto', 'edit', 'upload')),
  created_at timestamptz default now()
);

-- 2) Kategori produk (juga menjadi folder utama di Arsip)
create table if not exists public.kategori (
  id         bigint generated always as identity primary key,
  nama       text unique not null,
  urutan     int default 0,
  created_at timestamptz default now()
);
insert into public.kategori (nama, urutan) values
  ('Jas', 1), ('Kemeja', 2), ('Celana', 3), ('Rompi', 4), ('Beskap', 5), ('Lainnya', 99)
on conflict (nama) do nothing;

-- 3) Produk dan alurnya: baru > sudah_foto > siap_edit > diedit > selesai
create sequence if not exists public.kode_produk_seq;

create table if not exists public.produk (
  id                 uuid primary key default gen_random_uuid(),
  kode_produk        text unique,
  nama               text not null,
  kategori           text,
  jumlah             int not null default 1 check (jumlah > 0),
  status             text not null default 'baru'
                     check (status in ('baru', 'sudah_foto', 'siap_edit', 'diedit', 'selesai')),
  foto_referensi_url text,
  foto_url           text,
  edit_url           text,
  link_file          text,
  link_edit          text,
  link_ig            text,
  link_tiktok        text,
  link_fb            text,
  link_web           text,
  dibuat_oleh        uuid references auth.users(id),
  diarsipkan_at      timestamptz,
  diarsipkan_oleh    uuid references auth.users(id),
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);

-- Kode produk otomatis: FRM-001, FRM-002, ...
create or replace function public.isi_kode_produk()
returns trigger language plpgsql as $$
begin
  if new.kode_produk is null then
    new.kode_produk := 'FRM-' || lpad(nextval('public.kode_produk_seq')::text, 3, '0');
  end if;
  return new;
end $$;
drop trigger if exists isi_kode_produk on public.produk;
create trigger isi_kode_produk before insert on public.produk
  for each row execute function public.isi_kode_produk();

-- Waktu diubah otomatis
create or replace function public.isi_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists isi_updated_at on public.produk;
create trigger isi_updated_at before update on public.produk
  for each row execute function public.isi_updated_at();

-- 4) Fungsi bantu: role user yang sedang login
create or replace function public.role_saya()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- 5) Aturan akses (Row Level Security)
alter table public.profiles enable row level security;
alter table public.kategori enable row level security;
alter table public.produk   enable row level security;

-- Profil: tiap user hanya bisa membaca profilnya sendiri (nomor WA tim tidak terlihat orang lain)
drop policy if exists "profil_baca_sendiri" on public.profiles;
create policy "profil_baca_sendiri" on public.profiles
  for select to authenticated using (id = auth.uid());

-- Kategori: semua user login membaca; hanya Admin yang mengelola
drop policy if exists "kategori_baca" on public.kategori;
create policy "kategori_baca" on public.kategori
  for select to authenticated using (true);
drop policy if exists "kategori_kelola" on public.kategori;
create policy "kategori_kelola" on public.kategori
  for all to authenticated
  using (public.role_saya() = 'admin') with check (public.role_saya() = 'admin');

-- Produk: semua user login membaca & mengubah (batas per role dijaga oleh file 01);
-- hanya Admin yang menambah dan menghapus
drop policy if exists "produk_baca" on public.produk;
create policy "produk_baca" on public.produk
  for select to authenticated using (true);
drop policy if exists "produk_ubah" on public.produk;
create policy "produk_ubah" on public.produk
  for update to authenticated using (true) with check (true);
drop policy if exists "produk_tambah" on public.produk;
create policy "produk_tambah" on public.produk
  for insert to authenticated with check (public.role_saya() = 'admin');
drop policy if exists "produk_hapus" on public.produk;
create policy "produk_hapus" on public.produk
  for delete to authenticated using (public.role_saya() = 'admin');

-- 6) Penyimpanan foto pratinjau (bucket "product-photos")
insert into storage.buckets (id, name, public, file_size_limit)
values ('product-photos', 'product-photos', true, 10485760)
on conflict (id) do nothing;

drop policy if exists "foto_upload" on storage.objects;
create policy "foto_upload" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-photos');

-- 7) Realtime: papan langsung berubah di semua perangkat
do $$
declare t text;
begin
  foreach t in array array['produk', 'kategori'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
exception when others then
  raise notice 'Lewati realtime: %', sqlerrm;
end $$;

-- ============================================================
-- SETELAH FILE INI: buat akun di Supabase > Authentication > Users > Add user
--   Email   : <username>@studioalur.app   (login di aplikasi cukup ketik <username>)
--   Password: minimal 8 karakter, berbeda untuk tiap orang
-- Lalu daftarkan profilnya (ganti isi < >):
--   insert into public.profiles (id, nama, role)
--   select id, '<Nama Tampil>', '<admin|foto|edit|upload>'
--   from auth.users where email = '<username>@studioalur.app';
-- ============================================================
