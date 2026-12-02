-- ============================================================
-- STUDIO ALUR - Notifikasi WhatsApp otomatis (via Fonnte)
-- Setiap produk pindah tahap, tim berikutnya otomatis dapat WA:
--   Produk baru (Belum Foto)      -> Tim Foto
--   Dikirim ke Tim Edit           -> Tim Edit
--   Selesai diedit                -> Tim Upload
--   Sudah diupload                -> Admin
-- Jalankan sekali di Supabase > SQL Editor. Aman dijalankan ulang.
-- ============================================================

-- 1) Fitur kirim HTTP dari database (bawaan Supabase)
create extension if not exists pg_net with schema extensions;

-- 2) Kolom nomor WhatsApp tiap akun
alter table public.profiles add column if not exists wa text;

-- 3) Tempat menyimpan token Fonnte (tidak bisa dibaca dari aplikasi/browser)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.pengaturan (
  kunci text primary key,
  nilai text not null
);
insert into private.pengaturan (kunci, nilai) values
  ('fonnte_token',  'ISI_TOKEN_FONNTE'),
  ('link_aplikasi', 'http://localhost:8000')
on conflict (kunci) do nothing;

-- Link aplikasi yang dicantumkan di pesan WA (sementara: localhost)
update private.pengaturan set nilai = 'http://localhost:8000' where kunci = 'link_aplikasi';

-- 4) Fungsi kirim WA. target boleh beberapa nomor dipisah koma.
create or replace function private.kirim_wa(p_target text, p_pesan text)
returns bigint
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_id    bigint;
begin
  select nilai into v_token from private.pengaturan where kunci = 'fonnte_token';
  if v_token is null or v_token = 'ISI_TOKEN_FONNTE' or coalesce(p_target, '') = '' then
    return null;  -- token belum diisi: diam saja, tidak mengganggu aplikasi
  end if;

  -- Cegah salah tempel: data kode QR WhatsApp (diawali "2@" / berisi koma) bukan token Fonnte
  if v_token like '2@%' or position(',' in v_token) > 0 or length(v_token) > 60 then
    raise warning 'Token Fonnte salah: yang tersimpan adalah data kode QR. Ambil token dari tombol "Token" di dashboard Fonnte.';
    return null;
  end if;

  select net.http_post(
    url     := 'https://api.fonnte.com/send',
    body    := jsonb_build_object('target', p_target, 'message', p_pesan, 'countryCode', '62'),
    headers := jsonb_build_object('Authorization', v_token, 'Content-Type', 'application/json')
  ) into v_id;
  return v_id;
exception when others then
  raise warning 'Gagal kirim WA: %', sqlerrm;  -- kirim WA gagal tidak boleh menggagalkan simpan data
  return null;
end $$;

-- 5) Pemicu: tentukan siapa yang diberi tahu dan susun pesannya
create or replace function private.notif_alur_produk()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role   text;
  v_judul  text;
  v_ajakan text;
  v_target text;
  v_link   text;
  v_oleh   text;
  v_pesan  text;
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'baru' then return new; end if;
    v_role := 'foto';   v_judul := '🔔 *Produk Baru - Siap Difoto*';
    v_ajakan := 'Silakan difoto, lalu isi hasilnya di papan *Belum Foto*.';
  elsif new.status is distinct from old.status then
    case new.status
      when 'siap_edit' then
        v_role := 'edit';   v_judul := '📸 *Produk Siap Diedit*';
        v_ajakan := 'Silakan diedit. Cek papan *Belum Edit*.';
      when 'diedit' then
        v_role := 'upload'; v_judul := '🎨 *Hasil Edit Siap Diupload*';
        v_ajakan := 'Silakan diposting. Cek papan *Belum Upload*.';
      when 'selesai' then
        v_role := 'admin';  v_judul := '✅ *Produk Sudah Diupload*';
        v_ajakan := 'Produk sudah tayang. Bisa dicek lalu dipindahkan ke folder arsip.';
      else
        return new;
    end case;
  else
    return new;
  end if;

  -- Semua nomor WA milik role tujuan
  select string_agg(distinct regexp_replace(wa, '[^0-9]', '', 'g'), ',')
    into v_target
  from public.profiles
  where role = v_role and coalesce(regexp_replace(wa, '[^0-9]', '', 'g'), '') <> '';
  if v_target is null then return new; end if;

  select nilai into v_link from private.pengaturan where kunci = 'link_aplikasi';
  select nama into v_oleh from public.profiles where id = auth.uid();

  v_pesan := v_judul || E'\n\n'
    || 'Kode: '     || coalesce(new.kode_produk, '-') || E'\n'
    || 'Nama: '     || coalesce(new.nama, '-')        || E'\n'
    || 'Kategori: ' || coalesce(new.kategori, '-')    || E'\n'
    || 'Jumlah: '   || coalesce(new.jumlah::text, '1') || ' pcs';

  if new.status = 'siap_edit' and coalesce(new.link_file, '') <> '' then
    v_pesan := v_pesan || E'\nLokasi foto: ' || new.link_file;
  elsif new.status = 'diedit' and coalesce(new.link_edit, '') <> '' then
    v_pesan := v_pesan || E'\nLokasi hasil edit: ' || new.link_edit;
  elsif new.status = 'selesai' then
    v_pesan := v_pesan
      || coalesce(E'\nInstagram: ' || nullif(new.link_ig, ''), '')
      || coalesce(E'\nTikTok: '    || nullif(new.link_tiktok, ''), '')
      || coalesce(E'\nFacebook: '  || nullif(new.link_fb, ''), '')
      || coalesce(E'\nWebsite: '   || nullif(new.link_web, ''), '');
  end if;

  v_pesan := v_pesan || E'\n\n' || v_ajakan
    || coalesce(E'\nDikirim oleh: ' || v_oleh, '')
    || coalesce(E'\nBuka Studio Alur: ' || v_link, '');

  perform private.kirim_wa(v_target, v_pesan);
  return new;
end $$;

-- Dijalankan SETELAH data tersimpan (kode produk sudah terbentuk)
drop trigger if exists zz_notif_wa on public.produk;
create trigger zz_notif_wa
  after insert or update of status on public.produk
  for each row execute function private.notif_alur_produk();

-- 6) Alat uji: kirim satu pesan percobaan ke satu nomor
--    Pakai: select private.tes_wa('08xxxxxxxxxx');  -- ganti dengan nomor WA Anda
create or replace function private.tes_wa(p_nomor text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare v_id bigint;
begin
  v_id := private.kirim_wa(regexp_replace(p_nomor, '[^0-9]', '', 'g'),
                           '✅ Tes notifikasi Studio Alur berhasil. WhatsApp sudah tersambung.');
  if v_id is null then
    return 'Tidak terkirim: cek token Fonnte di private.pengaturan (lihat juga tab Messages/Warnings).';
  end if;
  return 'Permintaan dikirim (id ' || v_id || '). Cek hasilnya: select status_code, content from net._http_response where id = ' || v_id || ';';
end $$;
