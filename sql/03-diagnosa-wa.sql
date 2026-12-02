-- ============================================================
-- STUDIO ALUR - Perbaikan diagnosa notifikasi WA
-- Fungsi pengirim kini mencatat alasan gagal, dan tes_wa menampilkannya.
-- Jalankan seluruh isi file ini sekali di Supabase > SQL Editor.
-- ============================================================

create or replace function private.kirim_wa(p_target text, p_pesan text)
returns bigint
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text;
  v_id    bigint;
  v_alasan text;
begin
  select btrim(nilai) into v_token from private.pengaturan where kunci = 'fonnte_token';

  if v_token is null then
    v_alasan := 'Token belum ada di private.pengaturan';
  elsif v_token = 'ISI_TOKEN_FONNTE' then
    v_alasan := 'Token masih tulisan contoh ISI_TOKEN_FONNTE';
  elsif v_token like '2@%' or position(',' in v_token) > 0 or length(v_token) > 60 then
    v_alasan := 'Token berisi data kode QR, bukan token Fonnte';
  elsif coalesce(p_target, '') = '' then
    v_alasan := 'Nomor tujuan kosong';
  end if;

  if v_alasan is not null then
    insert into private.pengaturan (kunci, nilai) values ('error_terakhir', v_alasan)
    on conflict (kunci) do update set nilai = excluded.nilai;
    return null;
  end if;

  select net.http_post(
    url     := 'https://api.fonnte.com/send',
    body    := jsonb_build_object('target', p_target, 'message', p_pesan, 'countryCode', '62'),
    headers := jsonb_build_object('Authorization', v_token, 'Content-Type', 'application/json')
  ) into v_id;

  delete from private.pengaturan where kunci = 'error_terakhir';
  return v_id;
exception when others then
  begin
    insert into private.pengaturan (kunci, nilai) values ('error_terakhir', 'Error database: ' || sqlerrm)
    on conflict (kunci) do update set nilai = excluded.nilai;
  exception when others then null;
  end;
  return null;  -- kirim WA gagal tidak boleh menggagalkan simpan data
end $$;

create or replace function private.tes_wa(p_nomor text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
  v_err text;
begin
  v_id := private.kirim_wa(regexp_replace(p_nomor, '[^0-9]', '', 'g'),
                           '✅ Tes notifikasi Studio Alur berhasil. WhatsApp sudah tersambung.');
  if v_id is null then
    select nilai into v_err from private.pengaturan where kunci = 'error_terakhir';
    return 'Tidak terkirim. Penyebab: ' || coalesce(v_err, '(tidak diketahui)');
  end if;
  return 'Permintaan dikirim (id ' || v_id || '). Tunggu 5 detik lalu cek: select content from net._http_response where id = ' || v_id || ';';
end $$;
