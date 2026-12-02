-- ============================================================
-- STUDIO ALUR - Perbaikan izin: Tim Upload boleh memindahkan
-- produk "Sudah Upload" ke folder arsip.
-- Jalankan sekali di Supabase > SQL Editor. Aman dijalankan ulang.
-- ============================================================

-- 1) Lepas pemeriksa izin lama (yang memunculkan pesan "tidak berwenang").
--    Hanya trigger-nya yang dilepas, fungsi lama tetap ada (tidak dihapus).
do $$
declare r record;
begin
  for r in
    select t.tgname, p.proname
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.produk'::regclass
      and not t.tgisinternal
      and p.prosrc ilike '%tidak berwenang%'
  loop
    execute format('drop trigger %I on public.produk', r.tgname);
    raise notice 'Trigger lama dilepas: % (fungsi %)', r.tgname, r.proname;
  end loop;
end $$;

-- 2) Pemeriksa izin baru, sesuai alur Studio Alur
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
    boleh := array['kategori', 'diarsipkan_at', 'diarsipkan_oleh',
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

-- Nama diawali "a_" supaya dijalankan paling awal, sebelum trigger lain
drop trigger if exists a_cek_izin_produk on public.produk;
create trigger a_cek_izin_produk
  before update on public.produk
  for each row execute function public.cek_izin_produk();
