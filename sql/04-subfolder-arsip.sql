-- ============================================================
-- STUDIO ALUR - Subfolder bertingkat di Arsip Folder
-- Contoh: Gurkha > Gurkha Pleated > Warna Putih (tanpa batas tingkat)
-- Jalankan sekali di Supabase > SQL Editor. Aman dijalankan ulang.
-- ============================================================

-- 1) Tabel folder: tiap folder milik satu kategori, boleh punya induk folder
create table if not exists public.folder (
  id         bigint generated always as identity primary key,
  nama       text not null,
  kategori   text not null,
  parent_id  bigint references public.folder(id) on delete restrict,
  dibuat_oleh uuid references auth.users(id),
  created_at timestamptz default now()
);
create index if not exists folder_kategori_idx on public.folder (kategori);
create index if not exists folder_parent_idx   on public.folder (parent_id);

-- 2) Produk menyimpan subfolder tempatnya (kosong = langsung di folder kategori)
alter table public.produk add column if not exists folder_id bigint
  references public.folder(id) on delete set null;

-- 3) Izin: semua user login boleh melihat; Admin & Tim Upload boleh mengelola
alter table public.folder enable row level security;

drop policy if exists "folder_baca" on public.folder;
create policy "folder_baca" on public.folder
  for select to authenticated using (true);

drop policy if exists "folder_kelola" on public.folder;
create policy "folder_kelola" on public.folder
  for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'upload')))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'upload')));

-- 4) Realtime: perubahan folder langsung tampil di semua perangkat
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'folder') then
    alter publication supabase_realtime add table public.folder;
  end if;
exception when others then
  raise notice 'Lewati realtime: %', sqlerrm;
end $$;

-- 5) Perbarui pemeriksa izin produk: Tim Upload boleh memindahkan produk ke subfolder
create or replace function public.cek_izin_produk()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  peran   text;
  berubah text[];
  boleh   text[];
begin
  -- Perubahan dari SQL Editor / sistem (tanpa user login) tidak dibatasi
  if auth.uid() is null then return new; end if;

  select role into peran from public.profiles where id = auth.uid();
  if peran = 'admin' then return new; end if;

  -- Kolom yang nilainya benar-benar berubah
  select coalesce(array_agg(n.key), '{}') into berubah
  from jsonb_each(to_jsonb(new)) n
  where n.key <> 'updated_at'
    and n.value is distinct from (to_jsonb(old) -> n.key);

  if cardinality(berubah) = 0 then return new; end if;

  if peran = 'foto' and old.status in ('baru', 'sudah_foto')
     and new.status in ('baru', 'sudah_foto', 'siap_edit') then
    boleh := array['nama', 'kategori', 'jumlah', 'link_file', 'foto_url', 'status'];

  elsif peran = 'edit' and old.status in ('siap_edit', 'diedit')
     and new.status in ('siap_edit', 'diedit') then
    boleh := array['link_edit', 'edit_url', 'status'];

  elsif peran = 'upload' and old.status = 'diedit'
     and new.status in ('diedit', 'selesai') then
    boleh := array['link_ig', 'link_tiktok', 'link_fb', 'link_web', 'status'];

  elsif peran = 'upload' and old.status = 'selesai' and new.status = 'selesai' then
    -- Pindahkan ke folder arsip, atau perbaiki link postingan
    boleh := array['kategori', 'folder_id', 'diarsipkan_at', 'diarsipkan_oleh',
                   'link_ig', 'link_tiktok', 'link_fb', 'link_web'];

  else
    raise exception 'Role % tidak berwenang mengubah data pada status %',
      coalesce(peran, '(tanpa role)'), old.status;
  end if;

  if not (berubah <@ boleh) then
    raise exception 'Role % tidak berwenang mengubah kolom: %', peran,
      array_to_string(array(select unnest(berubah) except select unnest(boleh)), ', ');
  end if;

  return new;
end $$;

