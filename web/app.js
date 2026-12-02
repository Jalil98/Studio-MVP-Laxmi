// ============================================================
// STUDIO ALUR - Manajemen Foto Produk
// Alur: Belum Foto (baru) > Sudah Foto (sudah_foto) > Belum Edit (siap_edit)
//       > Sudah Edit / Belum Upload (diedit) > Sudah Upload (selesai)
// ============================================================

// ---------- Lokasi file di server kantor ----------
// GANTI sesuai alamat folder sharing di kantor.
// Di dalam tanda kutip, setiap tanda \ ditulis dua kali.
// Contoh: \\SERVER\Foto Produk  ditulis  '\\\\SERVER\\Foto Produk'
//         Z:\Foto Produk        ditulis  'Z:\\Foto Produk'
const SERVER_ROOT = '\\\\SERVER\\Foto Produk';

// ---------- Tampilkan error JavaScript langsung di layar ----------
function tampilkanError(pesan){
  let el = document.getElementById('errorBanner');
  if (!el) {
    el = document.createElement('div');
    el.id = 'errorBanner';
    el.style.cssText = 'position:fixed; left:12px; right:12px; bottom:12px; z-index:20000; background:#4A241A; color:#F2B7A8; border:1px solid #CD5C5C; border-radius:8px; padding:10px 14px; font:12px/1.5 monospace; white-space:pre-wrap; cursor:pointer;';
    el.title = 'Klik untuk menutup';
    el.onclick = () => el.remove();
    document.body.appendChild(el);
  }
  el.textContent = 'Error: ' + pesan + '\n(Screenshot pesan ini untuk perbaikan. Klik untuk menutup.)';
}
window.addEventListener('error', e => tampilkanError(e.message + (e.filename ? ' [' + e.filename.split('/').pop() + ':' + e.lineno + ']' : '')));
window.addEventListener('unhandledrejection', e => tampilkanError(e.reason && e.reason.message ? e.reason.message : String(e.reason)));

// ---------- Cek konfigurasi: URL dan anon key harus dari project yang sama ----------
function cekKonfigurasi(){
  try {
    const refUrl = new URL(SUPABASE_URL).hostname.split('.')[0];
    const payload = JSON.parse(atob(SUPABASE_ANON_KEY.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
    if (payload.ref && payload.ref !== refUrl) {
      return `config.js salah: anon key milik project "${payload.ref}", tapi URL mengarah ke project "${refUrl}". Ambil anon key dari project "${refUrl}".`;
    }
  } catch (e) {
    // Key format baru (sb_publishable_...) tidak bisa dicek, lewati saja
  }
  return '';
}
const CONFIG_ERROR = cekKonfigurasi();
if (CONFIG_ERROR) console.error(CONFIG_ERROR);

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false }
});

// ---------- Notifikasi WhatsApp ----------
// Sekarang dikirim otomatis oleh database Supabase (lihat sql/02-notifikasi-wa.sql),
// supaya token Fonnte tidak terlihat di browser dan pesan tetap terkirim
// dari perangkat mana pun. Fungsi ini sengaja dibiarkan kosong.
async function notifRole(role, pesan){ /* ditangani database */ }

// ---------- Data dasar ----------
const ROLE_LABELS = {
  admin:  'Admin',
  foto:   'Tim Foto',
  edit:   'Tim Edit',
  upload: 'Tim Upload'
};

const STATUSES = [
  { key:'baru',       label:'Belum Foto',                 color:'#9C978C' },
  { key:'sudah_foto', label:'Sudah Foto',                 color:'#5B8AA6' },
  { key:'siap_edit',  label:'Belum Edit',                 color:'#E4A73B' },
  { key:'diedit',     label:'Sudah Edit / Belum Upload',  color:'#3B82F6' },
  { key:'selesai',    label:'Sudah Upload',               color:'#7BA05B' },
];
const STATUS_LABEL = Object.fromEntries(STATUSES.map(s => [s.key, s.label]));

// Papan yang dilihat setiap role
const PAPAN_PER_ROLE = {
  admin:  ['baru', 'sudah_foto', 'siap_edit', 'diedit', 'selesai'],
  foto:   ['baru', 'sudah_foto'],
  edit:   ['siap_edit', 'diedit'],
  upload: ['diedit', 'selesai'],
};

// Judul kolom khusus per role
function labelKolom(role, key){
  if (role === 'edit'   && key === 'diedit') return 'Sudah Edit';
  if (role === 'upload' && key === 'diedit') return 'Belum Upload';
  return STATUS_LABEL[key];
}

let currentUser = null;
let products = [];        // produk yang masih di papan alur (belum diarsipkan)
let arsip = [];           // produk Sudah Upload yang sudah dipindah ke folder
let kategoriList = [];    // daftar kategori tetap dari tabel kategori
let realtimeChannel = null;
let tampilan = 'papan';   // 'papan' atau 'arsip'
let folderAktif = null;   // nama kategori yang sedang dibuka di Arsip
let subAktif = null;      // id subfolder yang sedang dibuka (null = langsung di kategori)
let folderList = [];      // semua subfolder dari tabel folder
const BATAS_ARSIP = 2000; // jumlah maksimal produk arsip yang dimuat

// ============================================================
// LOGIN / LOGOUT
// ============================================================
async function doLogin(){
  const raw = document.getElementById('loginUser').value.trim().toLowerCase();
  const password = document.getElementById('loginPass').value;
  const errEl = document.getElementById('loginError');
  errEl.textContent = '';
  if (CONFIG_ERROR) { errEl.textContent = CONFIG_ERROR; return; }
  if (!raw || !password) { errEl.textContent = 'Isi username dan password.'; return; }

  const email = raw.includes('@') ? raw : `${raw}@studioalur.app`;
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    let pesan = error.message;
    if (pesan === 'Failed to fetch') pesan = 'Tidak bisa terhubung ke Supabase. Cek SUPABASE_URL di config.js dan koneksi internet.';
    if (pesan === 'Invalid API key') pesan = 'Anon key di config.js tidak cocok dengan project Supabase.';
    if (pesan === 'Invalid login credentials') pesan = 'Username atau password salah, atau akun belum dibuat di Supabase.';
    errEl.textContent = 'Login gagal: ' + pesan;
    return;
  }

  const { data: profile, error: profErr } = await sb
    .from('profiles').select('id, nama, role').eq('id', data.user.id).single();
  if (profErr || !profile) {
    errEl.textContent = 'Akun belum punya profil. Jalankan setup-database.sql di Supabase.';
    await sb.auth.signOut();
    return;
  }
  if (!PAPAN_PER_ROLE[profile.role]) {
    errEl.textContent = `Role akun ini "${profile.role}". Ubah jadi admin, foto, edit, atau upload di tabel profiles.`;
    await sb.auth.signOut();
    return;
  }

  currentUser = profile;
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appRoot').style.display = 'block';
  renderUserBadge();
  await loadProducts();
  subscribeRealtime();
}

async function doLogout(){
  if (realtimeChannel) sb.removeChannel(realtimeChannel);
  await sb.auth.signOut();
  currentUser = null;
  document.getElementById('loginUser').value = '';
  document.getElementById('loginPass').value = '';
  document.getElementById('loginError').textContent = '';
  document.getElementById('appRoot').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('actionPanel').hidden = true;
  products = []; arsip = []; kategoriList = []; folderAktif = null; subAktif = null; folderList = [];
  document.getElementById('cariPapan').value = '';
  document.getElementById('cariArsip').value = '';
  gantiTampilan('papan');
  closeModal();
}

const VERSI_APP = 'v22';

function renderUserBadge(){
  const versi = document.getElementById('versiApp');
  if (versi) versi.textContent = 'MANAJEMEN FOTO PRODUK - ' + VERSI_APP;
  document.getElementById('userBadge').innerHTML = `
    <span class="user-name">${escapeHtml(currentUser.nama)}</span>
    <span class="user-role">${ROLE_LABELS[currentUser.role] || escapeHtml(currentUser.role)}</span>
    <button class="btn btn-ghost" onclick="doLogout()">Keluar</button>
  `;
}

// ============================================================
// DATA
// ============================================================
async function loadProducts(){
  const [papanRes, arsipRes, katRes, folderRes] = await Promise.all([
    sb.from('produk').select('*')
      .is('diarsipkan_at', null)
      .order('created_at', { ascending: false }),
    sb.from('produk').select('*')
      .not('diarsipkan_at', 'is', null)
      .order('diarsipkan_at', { ascending: false })
      .range(0, BATAS_ARSIP - 1),
    sb.from('kategori').select('*')
      .order('urutan', { ascending: true })
      .order('nama', { ascending: true }),
    sb.from('folder').select('*').order('nama', { ascending: true }),
  ]);

  const gagal = [
    papanRes.error && 'Papan: ' + papanRes.error.message,
    arsipRes.error && 'Arsip: ' + arsipRes.error.message,
    katRes.error   && 'Kategori: ' + katRes.error.message,
    folderRes.error && 'Subfolder: ' + folderRes.error.message + ' (jalankan sql/04-subfolder-arsip.sql)',
  ].filter(Boolean);
  if (gagal.length) tampilkanError(gagal.join('\n') + '\nJalankan SQL pembaruan database di Supabase.');

  products = papanRes.data || [];
  arsip = arsipRes.data || [];
  kategoriList = (katRes.data || []).map(k => k.nama);
  folderList = folderRes.data || [];
  if (subAktif && !folderList.some(f => f.id === subAktif)) subAktif = null;  // folder dihapus orang lain
  render();
}

// Hindari reload beruntun saat banyak perubahan masuk bersamaan
let reloadTimer = null;
function jadwalkanReload(){
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(loadProducts, 300);
}

function subscribeRealtime(){
  realtimeChannel = sb.channel('produk-live')
    .on('postgres_changes', { event:'*', schema:'public', table:'produk' }, jadwalkanReload)
    .on('postgres_changes', { event:'*', schema:'public', table:'kategori' }, jadwalkanReload)
    .on('postgres_changes', { event:'*', schema:'public', table:'folder' }, jadwalkanReload)
    .subscribe();
}

// Foto di aplikasi hanya untuk pratinjau, file asli disimpan di server kantor.
// Foto besar dikecilkan (sisi terpanjang maks 1600px, JPEG 85%) supaya upload cepat.
async function kompresGambar(file, maxSisi = 1600, kualitas = 0.85){
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  if (file.size < 1024 * 1024) return file; // di bawah 1 MB tidak diubah
  try {
    const bitmap = await createImageBitmap(file);
    const skala = Math.min(1, maxSisi / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * skala);
    canvas.height = Math.round(bitmap.height * skala);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', kualitas));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch (e) {
    return file; // format tidak didukung browser (cth. HEIC), upload apa adanya
  }
}

async function uploadFile(id, prefix, fileAsli){
  const file = await kompresGambar(fileAsli);
  const MAKS_MB = 10;
  if (file.size > MAKS_MB * 1024 * 1024) {
    throw new Error(`Ukuran file ${(file.size / 1048576).toFixed(1)} MB, maksimal ${MAKS_MB} MB. Simpan di server kantor dan isi lokasinya saja.`);
  }
  const namaAman = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  const path = `${id}/${prefix}-${Date.now()}-${namaAman}`;
  const { error } = await sb.storage.from('product-photos')
    .upload(path, file, { contentType: file.type || 'image/jpeg' });
  if (error) {
    const pesan = error.message === 'Failed to fetch'
      ? 'Koneksi ke penyimpanan terputus. Biasanya karena file terlalu besar atau internet tidak stabil. Coba lagi.'
      : error.message;
    throw new Error(pesan);
  }
  return sb.storage.from('product-photos').getPublicUrl(path).data.publicUrl;
}

async function ubahProduk(id, perubahan){
  const { error } = await sb.from('produk').update(perubahan).eq('id', id);
  if (error) { alert('Gagal menyimpan: ' + error.message); return false; }
  return true;
}

function cariProduk(id){ return products.find(x => x.id === id) || arsip.find(x => x.id === id); }

function setLoading(btn, aktif, teks){
  if (!btn) return;
  if (aktif) { btn.dataset.teks = btn.textContent; btn.textContent = teks || 'Menyimpan...'; btn.disabled = true; }
  else { btn.textContent = btn.dataset.teks || btn.textContent; btn.disabled = false; }
}

// ============================================================
// LOKASI FILE DI SERVER
// Disimpan di kolom link_file (foto mentah) dan link_edit (hasil edit).
// Kolom yang sama tetap menerima link https:// (cth. Google Drive).
// ============================================================
function namaFolderAman(s){
  return (s || 'Lainnya').toString().replace(/[\\/:*?"<>|]/g, '-').trim();
}

function saranLokasi(p, kategori, sub){
  const dasar = `${SERVER_ROOT}\\${namaFolderAman(kategori || p.kategori)}\\${namaFolderAman(p.kode_produk)}`;
  return sub ? `${dasar}\\${sub}` : dasar;
}

function isiLokasi(inputId, id, sub, selectId){
  const p = cariProduk(id);
  if (!p) return;
  const sel = selectId ? document.getElementById(selectId) : null;
  document.getElementById(inputId).value = saranLokasi(p, sel ? sel.value : p.kategori, sub);
}

// Kembalikan pesan error, atau '' kalau lokasi valid
function cekLokasi(nilai){
  if (!nilai) return '';
  if (/^https?:\/\//i.test(nilai)) return '';
  if (/^c:\\/i.test(nilai)) {
    return 'Lokasi ini ada di laptop/PC pribadi (drive C:), tim lain tidak bisa membukanya.\n\nSimpan file ke server kantor dulu, lalu isi lokasi foldernya (klik "Isi otomatis").';
  }
  if (!/^(\\\\|[a-z]:\\)/i.test(nilai)) {
    return 'Format lokasi tidak dikenali.\nIsi dengan folder server (diawali \\\\ atau huruf drive server seperti Z:\\), atau link yang diawali https://';
  }
  return '';
}

async function salinTeks(teks, btn){
  try {
    await navigator.clipboard.writeText(teks);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = teks;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (btn) {
    const asli = btn.textContent;
    btn.textContent = 'Tersalin ✓';
    setTimeout(() => { btn.textContent = asli; }, 1500);
  }
}

// ============================================================
// ADMIN: input produk baru (masuk ke Belum Foto)
// ============================================================
let fotoRefFile = null;

function onFotoRefSelected(input){
  if (input.files && input.files[0]) {
    fotoRefFile = input.files[0];
    const prev = document.getElementById('fotoRefPreviewName');
    if (prev) prev.textContent = 'Terpilih: ' + fotoRefFile.name;
  }
}
function triggerCameraCapture(){ document.getElementById('fFotoRefCamera')?.click(); }
function triggerFilePicker(){ document.getElementById('fFotoRef')?.click(); }

async function submitProduk(btn){
  const nama = document.getElementById('fNama').value.trim();
  const kategori = document.getElementById('fKategori').value;
  if (!kategori) { alert('Pilih kategori produk.'); return; }
  const jumlah = parseInt(document.getElementById('fQty').value) || 1;
  if (!nama) { alert('Nama produk wajib diisi.'); return; }

  setLoading(btn, true);
  const { data: inserted, error } = await sb.from('produk')
    .insert({ nama, kategori, jumlah, status: 'baru', dibuat_oleh: currentUser.id })
    .select().single();
  if (error) { setLoading(btn, false); alert('Gagal menambah produk: ' + error.message); return; }

  if (fotoRefFile) {
    try {
      const url = await uploadFile(inserted.id, 'referensi', fotoRefFile);
      await ubahProduk(inserted.id, { foto_referensi_url: url });
    } catch (e) { alert('Produk tersimpan, tapi foto referensi gagal diupload: ' + e.message); }
  }

  await notifRole('foto', `🔔 *Produk Baru (Belum Foto)*\n\nKode: ${inserted.kode_produk}\nNama: ${nama}\nKategori: ${kategori}\nJumlah: ${jumlah} pcs`);

  fotoRefFile = null;
  document.getElementById('fNama').value = '';
  document.getElementById('fKategori').value = '';
  document.getElementById('fQty').value = 1;
  document.getElementById('fotoRefPreviewName').textContent = '';
  setLoading(btn, false);
  await loadProducts();
}

// ============================================================
// ADMIN: kelola data & pindahkan status
// ============================================================
async function adminSimpanDetail(id, btn){
  const nama = document.getElementById('admNama').value.trim();
  const kategori = document.getElementById('admKategori').value;
  const jumlah = parseInt(document.getElementById('admJumlah').value) || 1;
  if (!nama) { alert('Nama produk tidak boleh kosong.'); return; }
  setLoading(btn, true);
  const lama = cariProduk(id);
  const perubahan = { nama, kategori, jumlah };
  if (lama && lama.kategori !== kategori && lama.folder_id) perubahan.folder_id = null;  // subfolder milik kategori lama
  const ok = await ubahProduk(id, perubahan);
  setLoading(btn, false);
  if (ok) { closeModal(); await loadProducts(); }
}

async function adminPindahStatus(id, btn){
  const statusBaru = document.getElementById('admStatus').value;
  const p = cariProduk(id);
  if (!p || p.status === statusBaru) { alert('Pilih status yang berbeda.'); return; }
  if (!confirm(`Pindahkan ${p.kode_produk} dari "${STATUS_LABEL[p.status]}" ke "${STATUS_LABEL[statusBaru]}"?`)) return;
  setLoading(btn, true);
  const perubahan = { status: statusBaru };
  if (p.diarsipkan_at && statusBaru !== 'selesai') { perubahan.diarsipkan_at = null; perubahan.diarsipkan_oleh = null; }
  const ok = await ubahProduk(id, perubahan);
  setLoading(btn, false);
  if (ok) { closeModal(); await loadProducts(); }
}

async function adminPindahCepat(id, statusBaru){
  const ok = await ubahProduk(id, { status: statusBaru });
  if (!ok) return;
  const p = cariProduk(id);
  if (statusBaru === 'siap_edit') {
    await notifRole('edit', `📸 *Produk Siap Diedit*\n\n${p ? p.kode_produk + ' - ' + p.nama : ''}\nCek papan Belum Edit.`);
  }
  await loadProducts();
}

async function deleteProduk(id){
  if (!confirm('Hapus produk ini? Tindakan tidak bisa dibatalkan.')) return;
  const { error } = await sb.from('produk').delete().eq('id', id);
  if (error) { alert('Gagal menghapus: ' + error.message); return; }
  closeModal();
  await loadProducts();
}

// ============================================================
// TIM FOTO: simpan file di server > isi lokasi > Sudah Foto > kirim ke Tim Edit
// ============================================================
async function fotoSimpan(id, btn){
  const p = cariProduk(id);
  const nama = document.getElementById('fotoNama').value.trim();
  const kategori = document.getElementById('fotoKategori').value;
  const jumlah = parseInt(document.getElementById('fotoJumlah').value) || 1;
  const link_file = document.getElementById('fotoLink').value.trim();
  const fileInput = document.getElementById('fotoFile');
  const adaFileBaru = fileInput.files && fileInput.files[0];

  if (!nama) { alert('Nama produk tidak boleh kosong.'); return; }
  const salah = cekLokasi(link_file);
  if (salah) { alert(salah); return; }
  if (!adaFileBaru && !link_file && !p.foto_url) {
    alert('Isi lokasi file di server, atau upload foto pratinjau terlebih dahulu.');
    return;
  }

  setLoading(btn, true, adaFileBaru ? 'Mengupload...' : 'Menyimpan...');
  const perubahan = { nama, kategori, jumlah, link_file, status: 'sudah_foto' };
  if (adaFileBaru) {
    try { perubahan.foto_url = await uploadFile(id, 'foto', fileInput.files[0]); }
    catch (e) { setLoading(btn, false); alert('Gagal upload foto: ' + e.message); return; }
  }
  const ok = await ubahProduk(id, perubahan);
  setLoading(btn, false);
  if (!ok) return;
  closeModal();
  await loadProducts();
}

async function fotoKirimKeEdit(id, btn){
  const p = cariProduk(id);
  if (!p.foto_url && !p.link_file) { alert('Belum ada hasil foto. Buka detail produk dan isi lokasi file di server dulu.'); return; }
  setLoading(btn, true, 'Mengirim...');
  const ok = await ubahProduk(id, { status: 'siap_edit' });
  setLoading(btn, false);
  if (!ok) return;
  await notifRole('edit', `📸 *Produk Siap Diedit*\n\n${p.kode_produk} - ${p.nama}${p.link_file ? '\nLokasi: ' + p.link_file : ''}\nCek papan Belum Edit.`);
  closeModal();
  await loadProducts();
}

// ============================================================
// TIM EDIT: buka foto mentah di server > simpan hasil edit di server > Sudah Edit
// ============================================================
async function editSimpan(id, btn){
  const p = cariProduk(id);
  const link_edit = document.getElementById('editLink').value.trim();
  const fileInput = document.getElementById('editFile');
  const adaFileBaru = fileInput.files && fileInput.files[0];

  const salah = cekLokasi(link_edit);
  if (salah) { alert(salah); return; }
  if (!adaFileBaru && !link_edit && !p.edit_url) {
    alert('Isi lokasi hasil edit di server, atau upload foto pratinjau hasil edit terlebih dahulu.');
    return;
  }

  setLoading(btn, true, adaFileBaru ? 'Mengupload...' : 'Menyimpan...');
  const perubahan = { link_edit, status: 'diedit' };
  if (adaFileBaru) {
    try { perubahan.edit_url = await uploadFile(id, 'edit', fileInput.files[0]); }
    catch (e) { setLoading(btn, false); alert('Gagal upload foto edit: ' + e.message); return; }
  }
  const ok = await ubahProduk(id, perubahan);
  setLoading(btn, false);
  if (!ok) return;

  await notifRole('upload', `🎨 *Hasil Edit Selesai*\n\n${p.kode_produk} - ${p.nama}${link_edit ? '\nLokasi: ' + link_edit : ''}\nCek papan Belum Upload.`);
  closeModal();
  await loadProducts();
}

// ============================================================
// TIM UPLOAD: isi link postingan > Sudah Upload
// ============================================================
async function uploadSimpan(id, btn){
  const p = cariProduk(id);
  const link_ig     = document.getElementById('linkIg').value.trim();
  const link_tiktok = document.getElementById('linkTiktok').value.trim();
  const link_fb     = document.getElementById('linkFb').value.trim();
  const link_web    = document.getElementById('linkWeb').value.trim();

  if (!link_ig && !link_tiktok && !link_fb && !link_web) {
    alert('Isi minimal satu link postingan.');
    return;
  }
  const semua = [link_ig, link_tiktok, link_fb, link_web].filter(Boolean);
  if (semua.some(l => !/^https?:\/\//i.test(l))) {
    alert('Setiap link harus diawali https://');
    return;
  }

  setLoading(btn, true);
  const ok = await ubahProduk(id, { link_ig, link_tiktok, link_fb, link_web, status: 'selesai' });
  setLoading(btn, false);
  if (!ok) return;

  await notifRole('admin', `✅ *Upload Selesai*\n\n${p.kode_produk} - ${p.nama} sudah dipublikasikan.`);
  closeModal();
  await loadProducts();
}

// ============================================================
// MODAL DETAIL PRODUK
// ============================================================
const S = {
  label: 'font-size:11px; color:#aaa; text-transform:uppercase; letter-spacing:0.5px;',
  input: 'width:100%; padding:10px; background:#2a2a2a; border:1px solid #444; color:#fff; border-radius:6px; box-sizing:border-box;',
  box:   (warna) => `display:flex; flex-direction:column; gap:12px; margin-bottom:16px; background:#252525; padding:14px; border-radius:8px; border:1px dashed ${warna};`,
  judul: (warna) => `font-size:12px; color:${warna}; font-weight:600;`,
  btn:   (warna) => `margin-top:4px; background:${warna}; color:#fff; padding:10px; border:none; border-radius:6px; cursor:pointer; font-weight:600;`,
  link:  'font-size:13px; color:#5B8AA6; text-decoration:underline; word-break:break-all;',
  catatan: 'font-size:12px; color:#aaa; line-height:1.5;',
};

function field(label, html){
  return `<div style="display:flex; flex-direction:column; gap:4px;"><label style="${S.label}">${label}</label>${html}</div>`;
}
function inputText(id, nilai, placeholder){
  return `<input type="text" id="${id}" value="${escapeHtml(nilai || '')}" placeholder="${escapeHtml(placeholder || '')}" style="${S.input}">`;
}
function inputLokasi(inputId, nilai, p, sub, selectId){
  return `
    <div style="display:flex; gap:6px; align-items:stretch;">
      <input type="text" id="${inputId}" value="${escapeHtml(nilai || '')}" placeholder="${escapeHtml(saranLokasi(p, p.kategori, sub))}" style="${S.input} flex:1; min-width:0; font-family:monospace; font-size:12px;">
      <button type="button" class="btn btn-ghost btn-sm" style="flex-shrink:0;" onclick="isiLokasi('${inputId}', '${p.id}', '${sub || ''}', '${selectId || ''}')">Isi otomatis</button>
    </div>`;
}
function opsiKategori(terpilih){
  const daftar = [...kategoriList];
  if (terpilih && !daftar.includes(terpilih)) daftar.push(terpilih);
  return daftar.map(k => `<option value="${escapeHtml(k)}" ${k === terpilih ? 'selected' : ''}>${escapeHtml(k)}</option>`).join('');
}
function selectKategori(id, terpilih){
  return `<select id="${id}" style="${S.input}">${opsiKategori(terpilih)}</select>`;
}

function linkAman(url, teks){
  if (!url || !/^https?:\/\//i.test(url)) return '';
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="${S.link}">${teks}</a>`;
}

// Link "Buka Folder": memakai protokol studioalur: yang dipasang sekali di tiap PC
// lewat pasang.bat (lihat folder alat/). Browser tidak mengizinkan link file:// dari situs https.
const PROTOKOL_FOLDER = 'studioalur';
const LINK_PEMASANG = 'alat/pemasang-studio-alur.zip';

function linkFolder(path){
  return `${PROTOKOL_FOLDER}:${encodeURIComponent(path)}`;
}

// Tampilkan lokasi file: link biasa kalau https, atau path server + tombol Buka Folder & Salin
function lokasiFile(nilai, judul){
  if (!nilai) return '';
  if (/^https?:\/\//i.test(nilai)) return `<div style="margin-top:8px;">${linkAman(nilai, '🔗 ' + judul)}</div>`;
  return `
    <div style="margin-top:10px;">
      <div style="${S.label} margin-bottom:4px;">📁 ${judul}</div>
      <a href="${escapeHtml(linkFolder(nilai))}" title="Buka folder ini di File Explorer"
         style="display:block; font-family:monospace; font-size:12px; background:#111; border:1px solid #444; border-radius:6px; padding:8px 10px; word-break:break-all; color:#9CC3DA; text-decoration:underline;">${escapeHtml(nilai)}</a>
      <div style="display:flex; gap:6px; margin-top:6px;">
        <a href="${escapeHtml(linkFolder(nilai))}" class="btn btn-primary btn-sm" style="flex:1; text-align:center; text-decoration:none; font-weight:600; border-radius:8px;">📂 Buka Folder</a>
        <button class="btn btn-ghost btn-sm" style="flex-shrink:0;" data-teks="${escapeHtml(nilai)}" onclick="salinTeks(this.dataset.teks, this)">Salin</button>
      </div>
    </div>`;
}

function gambar(url, judul){
  if (!url) return '';
  return `
    <div style="flex:1; min-width:140px;">
      <div style="${S.label} margin-bottom:4px;">${judul}</div>
      <div style="background:#111; border-radius:6px; overflow:hidden; border:1px solid #444;">
        <img src="${escapeHtml(url)}" style="width:100%; max-height:200px; object-fit:contain; cursor:zoom-in; display:block;" onclick="openLightbox(this.src)">
      </div>
      <a href="${escapeHtml(url)}" target="_blank" rel="noopener" download style="font-size:11px; color:#5B8AA6;">⬇ Unduh pratinjau</a>
    </div>`;
}

function openProductDetail(id){
  const p = cariProduk(id);
  if (!p) return;
  const role = currentUser.role;

  // ----- Ringkasan produk (untuk semua role) -----
  const ringkasan = `
    <div style="margin-bottom:16px;">
      <div style="font-size:16px; font-weight:600;">${escapeHtml(p.nama)}</div>
      <div style="font-size:13px; color:#aaa;">${escapeHtml(p.kategori || 'Umum')} · ${p.jumlah} pcs</div>
      <div style="margin-top:6px; font-size:12px; color:#E4A73B;">Status: ${p.diarsipkan_at ? 'Diarsipkan di folder ' + escapeHtml(p.kategori) : (STATUS_LABEL[p.status] || p.status)}</div>
    </div>`;

  // ----- Foto & lokasi file -----
  const fotoBlok = [
    gambar(p.foto_referensi_url, 'Foto Referensi'),
    gambar(p.foto_url, 'Pratinjau Foto Mentah'),
    gambar(p.edit_url, 'Pratinjau Hasil Edit'),
  ].join('');
  const lokasiBlok = [
    lokasiFile(p.link_file, 'Lokasi foto mentah di server'),
    lokasiFile(p.link_edit, 'Lokasi hasil edit di server'),
  ].join('');
  const fotoSection = `
    <div style="margin-bottom:16px;">
      ${fotoBlok ? `<div style="display:flex; gap:10px; flex-wrap:wrap;">${fotoBlok}</div>`
                 : '<div style="color:#777; font-size:13px; padding:12px; background:#222; border-radius:6px; text-align:center;">Belum ada foto pratinjau.</div>'}
      ${lokasiBlok}
      ${lokasiBlok.includes(PROTOKOL_FOLDER + ':') ? `<div style="${S.catatan} margin-top:8px;">Klik link atau <b>Buka Folder</b> untuk membuka folder di File Explorer. Hanya bisa dari PC Windows di jaringan kantor yang sudah dipasang <a href="${LINK_PEMASANG}" download style="color:#5B8AA6;">pemasang Studio Alur</a> (sekali saja per PC). Belum terpasang? Klik Salin, tekan Win+E, Ctrl+L, tempel, lalu Enter.</div>` : ''}
    </div>`;

  // ----- Link publikasi (jika sudah upload) -----
  const linkPublikasi = [
    linkAman(p.link_ig, '📷 Instagram'),
    linkAman(p.link_tiktok, '🎵 TikTok'),
    linkAman(p.link_fb, '📘 Facebook'),
    linkAman(p.link_web, '🌐 Website'),
  ].filter(Boolean).join('<br>');
  const publikasiSection = (p.status === 'selesai' && linkPublikasi) ? `
    <div style="${S.box('#7BA05B')} border-style:solid;">
      <div style="${S.judul('#7BA05B')}">Link Publikasi Aktif</div>
      <div style="line-height:1.9;">${linkPublikasi}</div>
    </div>` : '';

  // ----- Form per role -----
  let form = '';

  if (role === 'foto' && (p.status === 'baru' || p.status === 'sudah_foto')) {
    form = `
      <div style="${S.box('#5B8AA6')}">
        <div style="${S.judul('#5B8AA6')}">Form Tim Foto: hasil pemotretan</div>
        ${field('Nama Produk', inputText('fotoNama', p.nama))}
        ${field('Kategori', selectKategori('fotoKategori', p.kategori))}
        ${field('Jumlah (pcs)', `<input type="number" id="fotoJumlah" value="${p.jumlah || 1}" min="1" style="${S.input}">`)}
        ${field('Lokasi File di Server', inputLokasi('fotoLink', p.link_file, p, '', 'fotoKategori'))}
        <div style="${S.catatan}">Simpan file asli ke folder server, lalu klik <b>Isi otomatis</b> untuk mengisi lokasinya. Pastikan nama folder di server sama persis.</div>
        ${field('Upload Foto Pratinjau (opsional)', `<input type="file" id="fotoFile" accept="image/*" style="${S.input} font-size:12px;">`)}
        <div style="${S.catatan}">Cukup 1 foto terbaik sebagai gambar kecil di papan. Akan dikecilkan otomatis.</div>
        <button class="btn btn-sm" onclick="fotoSimpan('${p.id}', this)" style="${S.btn('#5B8AA6')}">
          ${p.status === 'baru' ? 'Simpan & Tandai Sudah Foto' : 'Perbarui Hasil Foto'}
        </button>
        ${p.status === 'sudah_foto' ? `
          <button class="btn btn-sm" onclick="fotoKirimKeEdit('${p.id}', this)" style="${S.btn('#E4A73B')} color:#141210;">Kirim ke Tim Edit</button>` : ''}
      </div>`;
  }

  if (role === 'edit' && p.status === 'siap_edit') {
    form = `
      <div style="${S.box('#3B82F6')}">
        <div style="${S.judul('#3B82F6')}">Form Tim Edit: hasil editing</div>
        <div style="${S.catatan}">Buka foto mentah dari lokasi server di bagian bawah, edit, simpan hasilnya ke subfolder <b>Edit</b>, lalu isi lokasinya di sini.</div>
        ${field('Lokasi Hasil Edit di Server', inputLokasi('editLink', p.link_edit, p, 'Edit', ''))}
        ${field('Upload Pratinjau Hasil Edit (opsional)', `<input type="file" id="editFile" accept="image/*" style="${S.input} font-size:12px;">`)}
        <button class="btn btn-sm" onclick="editSimpan('${p.id}', this)" style="${S.btn('#3B82F6')}">Simpan & Tandai Sudah Edit</button>
      </div>`;
  }

  if (role === 'upload' && p.status === 'diedit') {
    form = `
      <div style="${S.box('#7BA05B')}">
        <div style="${S.judul('#7BA05B')}">Form Tim Upload: link postingan</div>
        <div style="${S.catatan}">Ambil file hasil edit dari lokasi server di bagian bawah. Isi link untuk platform yang sudah diposting, minimal satu.</div>
        ${field('Link Instagram', inputText('linkIg', p.link_ig, 'https://instagram.com/p/...'))}
        ${field('Link TikTok', inputText('linkTiktok', p.link_tiktok, 'https://tiktok.com/@.../video/...'))}
        ${field('Link Facebook', inputText('linkFb', p.link_fb, 'https://facebook.com/...'))}
        ${field('Link Website', inputText('linkWeb', p.link_web, 'https://laxmitailors.com/...'))}
        <button class="btn btn-sm" onclick="uploadSimpan('${p.id}', this)" style="${S.btn('#7BA05B')}">Simpan & Pindahkan ke Sudah Upload</button>
      </div>`;
  }

  if (role === 'admin') {
    const opsi = STATUSES.map(s => `<option value="${s.key}" ${s.key === p.status ? 'selected' : ''}>${s.label}</option>`).join('');
    form = `
      <div style="${S.box('#D4AF37')}">
        <div style="${S.judul('#D4AF37')}">Kelola Produk (Admin)</div>
        ${field('Nama Produk', inputText('admNama', p.nama))}
        ${field('Kategori', selectKategori('admKategori', p.kategori))}
        ${field('Jumlah (pcs)', `<input type="number" id="admJumlah" value="${p.jumlah || 1}" min="1" style="${S.input}">`)}
        <button class="btn btn-primary btn-sm" onclick="adminSimpanDetail('${p.id}', this)">Simpan Perubahan Data</button>
        <div style="border-top:1px solid #333; margin-top:6px; padding-top:12px;">
          ${field('Pindahkan Status', `<select id="admStatus" style="${S.input}">${opsi}</select>`)}
          <button class="btn btn-ghost btn-sm" style="margin-top:8px; width:100%;" onclick="adminPindahStatus('${p.id}', this)">Pindahkan</button>
        </div>
      </div>`;
  }

  // ----- Arsip folder -----
  let arsipSection = '';
  if (p.diarsipkan_at) {
    arsipSection = `
      <div style="${S.box('#D4AF37')} border-style:solid;">
        <div style="${S.judul('#D4AF37')}">📁 ${escapeHtml(teksJalur(p))}</div>
        <div style="font-size:12px; color:#aaa;">Diarsipkan ${formatTanggal(p.diarsipkan_at)}</div>
        ${bisaKelolaFolder() ? `
          ${field('Pindah ke Subfolder', `<select id="pindahSub" style="${S.input}">${opsiFolder(p.kategori, folderProduk(p))}</select>`)}
          <button class="btn btn-ghost btn-sm" onclick="pindahSubfolder('${p.id}', this)">📂 Pindahkan</button>` : ''}
        ${role === 'admin' ? `
          <button class="btn btn-ghost btn-sm" onclick="keluarkanDariArsip('${p.id}', this)">Keluarkan dari Arsip (kembali ke Sudah Upload)</button>` : ''}
      </div>`;
  } else if (p.status === 'selesai' && (role === 'upload' || role === 'admin')) {
    arsipSection = `
      <div style="${S.box('#D4AF37')}">
        <div style="${S.judul('#D4AF37')}">Pindahkan ke Folder</div>
        <div style="font-size:12px; color:#aaa;">Cek link postingan sudah benar, lalu pindahkan ke folder kategorinya supaya papan tetap rapi.</div>
        ${field('Folder Kategori', selectKategori('arsipKategori', p.kategori).replace('<select ', '<select onchange="isiOpsiSub(this.value)" '))}
        ${field('Subfolder (opsional)', `<select id="arsipSub" style="${S.input}">${opsiFolder(p.kategori, null)}</select>`)}
        <button class="btn btn-sm" onclick="arsipkanProduk('${p.id}', this)" style="${S.btn('#D4AF37')} color:#141210;">📁 Pindahkan ke Folder</button>
      </div>`;
  }

  document.getElementById('modalRoot').innerHTML = `
    <div class="modal-backdrop" onclick="closeModal()" style="position:fixed; inset:0; background:rgba(0,0,0,0.85); display:flex; justify-content:center; align-items:center; z-index:9999; padding:20px; box-sizing:border-box;">
      <div onclick="event.stopPropagation()" style="max-width:520px; width:100%; background:#1c1c1c; padding:24px; border-radius:12px; border:1px solid #333; color:#fff; max-height:90vh; overflow-y:auto;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid #333; padding-bottom:10px;">
          <div>
            <span style="font-size:12px; color:#E4A73B; font-weight:600;">${escapeHtml(p.kode_produk || '-')}</span>
            <h3 style="margin:2px 0 0; font-size:18px;">Detail Produk</h3>
          </div>
          <button onclick="closeModal()" style="background:transparent; border:none; color:#aaa; font-size:20px; cursor:pointer;">✕</button>
        </div>
        ${ringkasan}
        ${form}
        ${publikasiSection}
        ${arsipSection}
        ${fotoSection}
        ${role === 'admin' ? `
          <div style="border-top:1px solid #333; padding-top:14px; display:flex; justify-content:flex-end;">
            <button class="btn btn-danger btn-sm" onclick="deleteProduk('${p.id}')">Hapus Produk Ini</button>
          </div>` : ''}
      </div>
    </div>`;
}

function openLightbox(url){
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.95); display:flex; justify-content:center; align-items:center; z-index:10000; cursor:zoom-out;';
  el.onclick = () => el.remove();
  const img = document.createElement('img');
  img.src = url;
  img.style.cssText = 'max-width:95vw; max-height:90vh; object-fit:contain; border-radius:6px;';
  el.appendChild(img);
  document.getElementById('modalRoot').appendChild(el);
}

function closeModal(){
  document.getElementById('modalRoot').innerHTML = '';
}

// ============================================================
// RENDER: panel kiri, papan, statistik
// ============================================================
function renderActionPanel(){
  // Form sudah tertulis di index.html; di sini hanya ditampilkan/disembunyikan
  const el = document.getElementById('actionPanel');
  el.hidden = currentUser.role !== 'admin';
  if (!el.hidden) renderPanelKategori();
}

function tombolKartu(role, p){
  const tombol = (teks, aksi) =>
    `<div style="margin-top:10px;" onclick="event.stopPropagation()">
       <button class="btn btn-primary btn-sm btn-block" onclick="${aksi}">${teks}</button>
     </div>`;

  if (role === 'admin' && p.status === 'baru')       return tombol('Tandai Sudah Foto', `adminPindahCepat('${p.id}','sudah_foto')`);
  if (role === 'admin' && p.status === 'sudah_foto') return tombol('Kirim ke Tim Edit', `adminPindahCepat('${p.id}','siap_edit')`);
  if (role === 'foto'  && p.status === 'baru')       return tombol('Isi Hasil Foto', `openProductDetail('${p.id}')`);
  if (role === 'foto'  && p.status === 'sudah_foto') return tombol('Kirim ke Tim Edit', `fotoKirimKeEdit('${p.id}', this)`);
  if (role === 'edit'  && p.status === 'siap_edit')  return tombol('Isi Hasil Edit', `openProductDetail('${p.id}')`);
  if (role === 'upload'&& p.status === 'diedit')     return tombol('Isi Link Postingan', `openProductDetail('${p.id}')`);
  if ((role === 'upload' || role === 'admin') && p.status === 'selesai')
    return tombol('📁 Pindahkan ke Folder', `openProductDetail('${p.id}')`);
  return '';
}

function renderBoard(){
  if (!currentUser) return;
  const role = currentUser.role;
  const papan = PAPAN_PER_ROLE[role] || [];
  const cols = document.getElementById('columns');
  cols.innerHTML = '';

  const kata = document.getElementById('cariPapan').value;
  const cocok = products.filter(p => papan.includes(p.status) && cocokPencarian(p, kata));
  const terlihat = products.filter(p => papan.includes(p.status));
  document.getElementById('totalCount').textContent = kata.trim()
    ? `${cocok.length} hasil dari ${terlihat.length} produk`
    : (role === 'admin' ? `${products.length} produk di papan` : `${terlihat.length} produk di papan Anda`);

  papan.forEach(key => {
    const s = STATUSES.find(x => x.key === key);
    const items = cocok.filter(p => p.status === key);
    const col = document.createElement('div');
    col.className = 'column';
    col.style.setProperty('--col-color', s.color);
    col.innerHTML = `<div class="column-head"><h3>${labelKolom(role, key)}</h3><span class="count">${items.length}</span></div>`;

    // Tombol arsipkan semua di kolom Sudah Upload
    const semuaSelesai = products.filter(p => p.status === 'selesai');
    if (key === 'selesai' && (role === 'upload' || role === 'admin') && semuaSelesai.length > 0) {
      col.innerHTML += `<button class="btn btn-ghost btn-sm btn-block arsip-semua" onclick="arsipkanSemua(this)">📁 Arsipkan Semua (${semuaSelesai.length})</button>`;
    }

    if (items.length === 0) {
      col.innerHTML += `<div class="empty-col">${kata.trim() ? 'Tidak ada yang cocok' : 'Kosong'}</div>`;
    }
    items.forEach(p => {
      const foto = p.edit_url || p.foto_url || p.foto_referensi_url;
      const adaLokasi = p.link_edit || p.link_file;
      const card = document.createElement('div');
      card.className = 'film-card';
      card.onclick = () => openProductDetail(p.id);
      card.innerHTML = `
        <span class="frm">${escapeHtml(p.kode_produk)}</span>
        <div class="nm">${escapeHtml(p.nama)}</div>
        <div class="meta">${escapeHtml(p.kategori || 'Lainnya')} · ${p.jumlah} pcs${adaLokasi ? ' · 📁 di server' : ''}</div>
        ${foto ? `<img class="thumb" src="${escapeHtml(foto)}" style="pointer-events:none;">` : ''}
        ${tombolKartu(role, p)}
      `;
      col.appendChild(card);
    });
    cols.appendChild(col);
  });

  renderStats();
}

function renderStats(){
  const el = document.getElementById('statsRow');
  if (currentUser.role !== 'admin') { el.innerHTML = ''; return; }
  const hitung = key => products.filter(p => p.status === key).length;
  el.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card"><div class="n">${products.length + arsip.length}</div><div class="l">Total produk</div></div>
      <div class="stat-card"><div class="n">${hitung('baru') + hitung('sudah_foto')}</div><div class="l">Tahap foto</div></div>
      <div class="stat-card"><div class="n">${hitung('siap_edit') + hitung('diedit')}</div><div class="l">Tahap edit & antre upload</div></div>
      <div class="stat-card"><div class="n">${hitung('selesai')}</div><div class="l">Sudah upload, belum diarsip</div></div>
      <div class="stat-card"><div class="n">${arsip.length}</div><div class="l">Tersimpan di folder</div></div>
    </div>`;
}

function render(){
  if (!currentUser) return;
  renderActionPanel();
  renderBoard();
  renderArsip();
}

function escapeHtml(str){
  if (str === null || str === undefined) return '';
  return str.toString()
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// ============================================================
// PENCARIAN & UTILITAS
// ============================================================
function cocokPencarian(p, kata){
  const q = (kata || '').trim().toLowerCase();
  if (!q) return true;
  return [p.nama, p.kode_produk, p.kategori, ...jalurFolder(folderProduk(p)).map(f => f.nama)]
    .some(v => (v || '').toString().toLowerCase().includes(q));
}

function dalamPeriode(p, periode){
  if (!periode || periode === 'semua') return true;
  const t = new Date(p.diarsipkan_at || p.updated_at || p.created_at);
  const now = new Date();
  if (periode === 'bulan') return t.getFullYear() === now.getFullYear() && t.getMonth() === now.getMonth();
  const hari = parseInt(periode, 10);
  return (now - t) <= hari * 24 * 60 * 60 * 1000;
}

function formatTanggal(iso){
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' });
}

function gantiTampilan(nama){
  tampilan = nama;
  document.getElementById('papanView').style.display = nama === 'papan' ? '' : 'none';
  document.getElementById('arsipView').style.display = nama === 'arsip' ? '' : 'none';
  document.querySelectorAll('#viewTabs .tab').forEach(b => b.classList.toggle('active', b.dataset.view === nama));
  if (nama === 'arsip' && currentUser) renderArsip();
}

// ============================================================
// ARSIP: pindahkan produk Sudah Upload ke folder kategori
// ============================================================
async function arsipkanProduk(id, btn){
  const kategori = document.getElementById('arsipKategori').value;
  if (!kategori) { alert('Pilih folder kategori.'); return; }
  setLoading(btn, true, 'Memindahkan...');
  const subVal = document.getElementById('arsipSub')?.value;
  const ok = await ubahProduk(id, {
    kategori,
    folder_id: subVal ? Number(subVal) : null,
    diarsipkan_at: new Date().toISOString(),
    diarsipkan_oleh: currentUser.id,
  });
  setLoading(btn, false);
  if (!ok) return;
  closeModal();
  await loadProducts();
}

async function arsipkanSemua(btn){
  const daftar = products.filter(p => p.status === 'selesai');
  if (daftar.length === 0) return;
  const ringkas = {};
  daftar.forEach(p => { ringkas[p.kategori || 'Lainnya'] = (ringkas[p.kategori || 'Lainnya'] || 0) + 1; });
  const rincian = Object.entries(ringkas).map(([k, n]) => `• ${k}: ${n} produk`).join('\n');
  if (!confirm(`Pindahkan ${daftar.length} produk Sudah Upload ke folder kategorinya masing-masing?\n\n${rincian}`)) return;

  setLoading(btn, true, 'Memindahkan...');
  const { error } = await sb.from('produk')
    .update({ diarsipkan_at: new Date().toISOString(), diarsipkan_oleh: currentUser.id })
    .in('id', daftar.map(p => p.id));
  setLoading(btn, false);
  if (error) { alert('Gagal mengarsipkan: ' + error.message); return; }
  await loadProducts();
}

async function keluarkanDariArsip(id, btn){
  if (!confirm('Kembalikan produk ini ke papan Sudah Upload?')) return;
  setLoading(btn, true);
  const ok = await ubahProduk(id, { diarsipkan_at: null, diarsipkan_oleh: null });
  setLoading(btn, false);
  if (!ok) return;
  closeModal();
  await loadProducts();
}

function bukaFolder(nama){
  folderAktif = nama;
  subAktif = null;
  renderArsip();
  document.getElementById('arsipView').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Dari panel Kelola Kategori: buka folder kategori di tab Arsip
function bukaFolderDariPanel(nama){
  document.getElementById('cariArsip').value = '';
  gantiTampilan('arsip');
  bukaFolder(nama);
}

function kartuArsip(p, tampilkanFolder, infoStatus){
  const foto = p.edit_url || p.foto_url || p.foto_referensi_url;
  const ikon = [
    p.link_ig     && `<a href="${escapeHtml(p.link_ig)}" target="_blank" rel="noopener" title="Instagram" onclick="event.stopPropagation()">IG</a>`,
    p.link_tiktok && `<a href="${escapeHtml(p.link_tiktok)}" target="_blank" rel="noopener" title="TikTok" onclick="event.stopPropagation()">TT</a>`,
    p.link_fb     && `<a href="${escapeHtml(p.link_fb)}" target="_blank" rel="noopener" title="Facebook" onclick="event.stopPropagation()">FB</a>`,
    p.link_web    && `<a href="${escapeHtml(p.link_web)}" target="_blank" rel="noopener" title="Website" onclick="event.stopPropagation()">Web</a>`,
  ].filter(Boolean).join('');
  return `
    <div class="arsip-item" onclick="openProductDetail('${p.id}')">
      ${foto ? `<img src="${escapeHtml(foto)}" alt="">` : '<div class="arsip-noimg">Tanpa foto</div>'}
      <div class="arsip-info">
        <span class="frm">${escapeHtml(p.kode_produk)}</span>
        <div class="nm">${escapeHtml(p.nama)}</div>
        <div class="meta">${tampilkanFolder ? '📁 ' + escapeHtml(teksJalur(p)) + ' · ' : ''}${p.jumlah} pcs · ${infoStatus || formatTanggal(p.diarsipkan_at)}</div>
        ${ikon ? `<div class="arsip-links">${ikon}</div>` : ''}
      </div>
    </div>`;
}

function renderArsip(){
  if (!currentUser) return;
  const el = document.getElementById('arsipIsi');
  const judul = document.getElementById('arsipJudul');
  const info = document.getElementById('arsipCount');
  const kata = document.getElementById('cariArsip').value;
  const periode = document.getElementById('filterPeriode').value;
  const dalamWaktu = arsip.filter(p => dalamPeriode(p, periode));
  const catatanBatas = arsip.length >= BATAS_ARSIP
    ? `<p class="hint">Menampilkan ${BATAS_ARSIP} arsip terbaru.</p>` : '';

  // 1) Mode pencarian: cari di semua folder sekaligus
  if (kata.trim()) {
    const hasil = dalamWaktu.filter(p => cocokPencarian(p, kata));
    judul.textContent = 'Hasil pencarian';
    info.textContent = `${hasil.length} produk ditemukan`;
    el.innerHTML = hasil.length
      ? `<div class="arsip-list">${hasil.map(p => kartuArsip(p, true)).join('')}</div>${catatanBatas}`
      : '<div class="empty-col">Tidak ada produk yang cocok. Coba kata lain, atau ubah filter waktu.</div>';
    return;
  }

  // 2) Isi satu folder kategori (dan subfolder di dalamnya)
  if (folderAktif) {
    renderIsiFolder(el, judul, info, dalamWaktu, catatanBatas);
    return;
  }

  // 3) Daftar folder per kategori
  const semuaFolder = [...kategoriList];
  arsip.forEach(p => { const k = p.kategori || 'Lainnya'; if (!semuaFolder.includes(k)) semuaFolder.push(k); });

  judul.textContent = 'Arsip folder';
  info.textContent = `${dalamWaktu.length} produk di ${semuaFolder.length} folder`;
  el.innerHTML = `
    <div class="folder-grid">
      ${semuaFolder.map(k => {
        const isi = dalamWaktu.filter(p => (p.kategori || 'Lainnya') === k);
        const terbaru = isi[0];
        const sampul = terbaru && (terbaru.edit_url || terbaru.foto_url);
        return `
          <div class="folder-card ${isi.length ? '' : 'kosong'}" onclick="bukaFolder('${escapeHtml(k).replace(/&#039;/g, "\\'")}')">
            <div class="folder-cover">${sampul ? `<img src="${escapeHtml(sampul)}" alt="">` : '<span>📁</span>'}</div>
            <div class="folder-nama">${escapeHtml(k)}</div>
            <div class="folder-meta">${isi.length} produk${terbaru ? ' · terakhir ' + formatTanggal(terbaru.diarsipkan_at) : ''}</div>
          </div>`;
      }).join('')}
    </div>
    ${catatanBatas}`;
}

// ============================================================
// SUBFOLDER ARSIP (bertingkat tanpa batas)
// ============================================================
function bisaKelolaFolder(){ return currentUser && (currentUser.role === 'admin' || currentUser.role === 'upload'); }

function cariFolder(id){ return folderList.find(f => f.id === id) || null; }

// Subfolder produk yang sah (harus milik kategori produk itu)
function folderProduk(p){
  const f = cariFolder(p.folder_id);
  return f && f.kategori === (p.kategori || 'Lainnya') ? f.id : null;
}

function anakFolder(kategori, indukId){
  return folderList
    .filter(f => f.kategori === kategori && (f.parent_id ?? null) === (indukId ?? null))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }));
}

// Jalur dari subfolder teratas sampai folder ini
function jalurFolder(id){
  const jalur = [];
  let f = cariFolder(id), aman = 0;
  while (f && aman++ < 50) { jalur.unshift(f); f = cariFolder(f.parent_id); }
  return jalur;
}

function teksJalur(p){
  return [p.kategori || 'Lainnya', ...jalurFolder(folderProduk(p)).map(f => f.nama)].join(' / ');
}

// Semua id folder ini beserta seluruh turunannya
function idTurunan(id){
  const hasil = new Set([id]);
  let tambah = true;
  while (tambah) {
    tambah = false;
    folderList.forEach(f => { if (hasil.has(f.parent_id) && !hasil.has(f.id)) { hasil.add(f.id); tambah = true; } });
  }
  return hasil;
}

// Pilihan subfolder bertingkat untuk <select>
function opsiFolder(kategori, terpilih){
  let html = `<option value="">Langsung di ${escapeHtml(kategori || 'Lainnya')}</option>`;
  (function susun(indukId, tingkat){
    anakFolder(kategori, indukId).forEach(f => {
      html += `<option value="${f.id}" ${f.id === terpilih ? 'selected' : ''}>${'   '.repeat(tingkat)}└ ${escapeHtml(f.nama)}</option>`;
      susun(f.id, tingkat + 1);
    });
  })(null, 0);
  return html;
}
function isiOpsiSub(kategori){
  const el = document.getElementById('arsipSub');
  if (el) el.innerHTML = opsiFolder(kategori, null);
}

function bukaSubfolder(id){
  subAktif = id;
  renderArsip();
  document.getElementById('arsipView').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function naikSatuTingkat(){
  const f = cariFolder(subAktif);
  if (f) bukaSubfolder(f.parent_id ?? null); else bukaFolder(null);
}

function renderIsiFolder(el, judul, info, dalamWaktu, catatanBatas){
  const kat = folderAktif;
  const diKategori = dalamWaktu.filter(p => (p.kategori || 'Lainnya') === kat);
  const langsung = diKategori.filter(p => folderProduk(p) === (subAktif ?? null));
  const anak = anakFolder(kat, subAktif);
  const jalur = jalurFolder(subAktif);
  const kelola = bisaKelolaFolder();

  judul.textContent = '📁 ' + [kat, ...jalur.map(f => f.nama)].join(' / ');
  info.textContent = `${anak.length} subfolder · ${langsung.length} produk di sini`;

  const remah = [`<a onclick="bukaFolder(null)">Semua folder</a>`,
    `<a onclick="bukaSubfolder(null)">${escapeHtml(kat)}</a>`,
    ...jalur.map(f => `<a onclick="bukaSubfolder(${f.id})">${escapeHtml(f.nama)}</a>`)];

  const kartuSub = anak.map(f => {
    const ids = idTurunan(f.id);
    const isi = diKategori.filter(p => ids.has(folderProduk(p)));
    const jumlahSub = folderList.filter(x => ids.has(x.id) && x.id !== f.id).length;
    const terbaru = isi[0];
    const sampul = terbaru && (terbaru.edit_url || terbaru.foto_url);
    return `
      <div class="folder-card subfolder ${isi.length || jumlahSub ? '' : 'kosong'}" onclick="bukaSubfolder(${f.id})">
        <div class="folder-cover">${sampul ? `<img src="${escapeHtml(sampul)}" alt="">` : '<span>📂</span>'}</div>
        <div class="folder-nama">${escapeHtml(f.nama)}</div>
        <div class="folder-meta">${isi.length} produk${jumlahSub ? ' · ' + jumlahSub + ' subfolder' : ''}</div>
        ${kelola ? `
          <div class="folder-aksi" onclick="event.stopPropagation()">
            <button class="btn-link" onclick="gantiNamaFolder(${f.id})">ubah nama</button>
            <button class="btn-link" onclick="hapusFolder(${f.id})">hapus</button>
          </div>` : ''}
      </div>`;
  }).join('');

  const diPapan = !subAktif ? products.filter(p => (p.kategori || 'Lainnya') === kat) : [];
  const judulBagian = t => `<h3 class="arsip-subjudul">${t}</h3>`;

  el.innerHTML = `
    <div class="remah">${remah.join('<span>›</span>')}</div>
    <div class="arsip-toolbar">
      <button class="btn btn-ghost btn-sm" onclick="naikSatuTingkat()">← Kembali</button>
      ${kelola ? `<button class="btn btn-primary btn-sm" onclick="buatFolder()">＋ Folder baru</button>` : ''}
    </div>
    ${anak.length ? judulBagian(`Subfolder (${anak.length})`) + `<div class="folder-grid">${kartuSub}</div>` : ''}
    ${judulBagian(`Produk di sini (${langsung.length})`)}
    ${langsung.length
      ? `<div class="arsip-list">${langsung.map(p => kartuArsip(p, false)).join('')}</div>${catatanBatas}`
      : `<div class="empty-col">${anak.length ? 'Semua produk ada di dalam subfolder.' : 'Belum ada produk di folder ini' + (dalamWaktu.length !== arsip.length ? ' untuk periode yang dipilih' : '') + '.'}${kelola ? ' Pindahkan produk lewat detail produk.' : ''}</div>`}
    ${diPapan.length ? judulBagian(`Masih di papan alur (${diPapan.length})`) +
      `<div class="arsip-list">${diPapan.map(p => kartuArsip(p, false, 'Status: ' + (STATUS_LABEL[p.status] || p.status))).join('')}</div>` : ''}`;
}

function rapikanNama(teks){ return (teks || '').trim().replace(/\s+/g, ' ').slice(0, 60); }

async function buatFolder(){
  const lokasi = [folderAktif, ...jalurFolder(subAktif).map(f => f.nama)].join(' / ');
  const nama = rapikanNama(prompt(`Nama folder baru di dalam "${lokasi}":\n(cth. kode atau jenis produk)`));
  if (!nama) return;
  if (anakFolder(folderAktif, subAktif).some(f => f.nama.toLowerCase() === nama.toLowerCase())) {
    alert(`Folder "${nama}" sudah ada di sini.`); return;
  }
  const { error } = await sb.from('folder').insert({ nama, kategori: folderAktif, parent_id: subAktif, dibuat_oleh: currentUser.id });
  if (error) { alert('Gagal membuat folder: ' + error.message); return; }
  await loadProducts();
}

async function gantiNamaFolder(id){
  const f = cariFolder(id); if (!f) return;
  const nama = rapikanNama(prompt('Nama baru folder:', f.nama));
  if (!nama || nama === f.nama) return;
  if (anakFolder(f.kategori, f.parent_id).some(x => x.id !== id && x.nama.toLowerCase() === nama.toLowerCase())) {
    alert(`Folder "${nama}" sudah ada di tempat yang sama.`); return;
  }
  const { error } = await sb.from('folder').update({ nama }).eq('id', id);
  if (error) { alert('Gagal mengubah nama: ' + error.message); return; }
  await loadProducts();
}

async function hapusFolder(id){
  const f = cariFolder(id); if (!f) return;
  const adaSub = folderList.some(x => x.parent_id === id);
  const adaProduk = [...arsip, ...products].some(p => p.folder_id === id);
  if (adaSub || adaProduk) {
    alert(`Folder "${f.nama}" belum kosong.\nPindahkan dulu ${adaSub ? 'subfolder' : ''}${adaSub && adaProduk ? ' dan ' : ''}${adaProduk ? 'produk' : ''} di dalamnya.`);
    return;
  }
  if (!confirm(`Hapus folder "${f.nama}"?`)) return;
  const { error } = await sb.from('folder').delete().eq('id', id);
  if (error) { alert('Gagal menghapus folder: ' + error.message); return; }
  await loadProducts();
}

async function pindahSubfolder(id, btn){
  const val = document.getElementById('pindahSub').value;
  setLoading(btn, true, 'Memindahkan...');
  const ok = await ubahProduk(id, { folder_id: val ? Number(val) : null });
  setLoading(btn, false);
  if (!ok) return;
  closeModal();
  await loadProducts();
}

// ============================================================
// ADMIN: kelola daftar kategori
// ============================================================
function renderPanelKategori(){
  // Perbarui dropdown kategori di form input (pertahankan pilihan)
  const sel = document.getElementById('fKategori');
  if (sel) {
    const pilihan = sel.value;
    sel.innerHTML = '<option value="">Pilih kategori</option>' + opsiKategori(pilihan);
    sel.value = pilihan;
  }

  const el = document.getElementById('kelolaKategori');
  if (!el) return;
  const jumlahPakai = k => [...products, ...arsip].filter(p => p.kategori === k).length;
  el.innerHTML = `
    <h2 style="margin-top:28px;">Kelola Kategori</h2>
    <p class="hint">Kategori ini dipakai di form input, menjadi nama folder arsip, dan nama folder di server. Klik nama kategori untuk melihat isi foldernya.</p>
    <div class="kategori-list">
      ${kategoriList.map(k => {
        const n = jumlahPakai(k);
        return `
          <div class="kategori-row">
            <button onclick="bukaFolderDariPanel('${escapeHtml(k).replace(/&#039;/g, "\\'")}')" title="Lihat isi folder ${escapeHtml(k)}"
              style="flex:1; text-align:left; background:none; border:none; padding:0; color:inherit; font:inherit; cursor:pointer;"
              onmouseover="this.style.color='var(--amber)'" onmouseout="this.style.color='inherit'">📁 ${escapeHtml(k)} <small>(${n})</small></button>
            ${n === 0
              ? `<button class="btn-link" onclick="hapusKategori('${escapeHtml(k).replace(/&#039;/g, "\\'")}')">hapus</button>`
              : '<small class="hint" title="Masih dipakai produk">dipakai</small>'}
          </div>`;
      }).join('')}
    </div>
    <div class="custom-platform-row">
      <input type="text" id="kategoriBaru" placeholder="Kategori baru, cth. Tuxedo" onkeydown="if(event.key==='Enter') tambahKategori(this.nextElementSibling)">
      <button class="btn btn-ghost btn-sm" onclick="tambahKategori(this)">Tambah</button>
    </div>`;
}

async function tambahKategori(btn){
  const input = document.getElementById('kategoriBaru');
  const mentah = input.value.trim().replace(/\s+/g, ' ');
  if (!mentah) { alert('Isi nama kategori.'); return; }
  const nama = mentah.replace(/\w\S*/g, t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
  if (kategoriList.some(k => k.toLowerCase() === nama.toLowerCase())) { alert(`Kategori "${nama}" sudah ada.`); return; }

  setLoading(btn, true, '...');
  const { error } = await sb.from('kategori').insert({ nama });
  setLoading(btn, false);
  if (error) { alert('Gagal menambah kategori: ' + error.message); return; }
  input.value = '';
  await loadProducts();
}

async function hapusKategori(nama){
  if (folderList.some(f => f.kategori === nama)) { alert(`Kategori "${nama}" masih punya subfolder. Hapus subfoldernya dulu di Arsip Folder.`); return; }
  if (!confirm(`Hapus kategori "${nama}"?`)) return;
  const { error } = await sb.from('kategori').delete().eq('nama', nama);
  if (error) { alert('Gagal menghapus kategori: ' + error.message); return; }
  await loadProducts();
}

// ============================================================
// MASKOT KUCING (halaman login)
// Kepala menoleh & mata mengikuti cursor, berkedip, menutup mata
// saat password diketik, menggeleng saat login gagal.
// ============================================================
(function maskotKucing(){
  const kucing = document.getElementById('loginCat');
  if (!kucing) return;
  const layarLogin = document.getElementById('loginScreen');
  const kepala = kucing.querySelector('#catHead');
  const mata = [...kucing.querySelectorAll('.cat-eye')];
  const iris = [...kucing.querySelectorAll('.cat-iris')];
  const hemat = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HALUS = hemat ? 1 : 0.14;   // kehalusan gerak (1 = langsung)
  const MAKS_IRIS = 6;              // jarak gerak bola mata (unit SVG)

  let titik = null;                 // posisi cursor/sentuhan terakhir di layar
  const kini = { kepala: 0, naik: 0, mata: iris.map(() => ({ x: 0, y: 0 })) };

  const batas = (v, a, b) => Math.max(a, Math.min(b, v));
  const terlihat = () => layarLogin && layarLogin.style.display !== 'none';

  window.addEventListener('mousemove', e => { titik = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('touchmove', e => {
    const t = e.touches[0]; if (t) titik = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  document.addEventListener('mouseleave', () => { titik = null; });

  // Saat mengetik username, kucing melirik ke arah teks yang diketik
  const inUser = document.getElementById('loginUser');
  const lirikKetikan = () => {
    const r = inUser.getBoundingClientRect();
    titik = { x: r.left + Math.min(r.width - 10, 14 + inUser.value.length * 8), y: r.top + r.height / 2 };
  };
  inUser?.addEventListener('focus', lirikKetikan);
  inUser?.addEventListener('input', lirikKetikan);

  // Saat mengisi password, kaki menutup mata
  const inPass = document.getElementById('loginPass');
  inPass?.addEventListener('focus', () => kucing.classList.add('tutup'));
  inPass?.addEventListener('blur',  () => kucing.classList.remove('tutup'));

  // Login gagal: kucing menggeleng
  const errEl = document.getElementById('loginError');
  if (errEl) new MutationObserver(() => {
    if (!errEl.textContent.trim()) return;
    kucing.classList.remove('geleng'); void kucing.offsetWidth; kucing.classList.add('geleng');
  }).observe(errEl, { childList: true, characterData: true, subtree: true });

  // Kedip acak setiap 2,5 - 6 detik
  (function jadwalKedip(){
    setTimeout(() => {
      if (terlihat() && !kucing.classList.contains('tutup')) {
        kucing.classList.add('berkedip');
        setTimeout(() => kucing.classList.remove('berkedip'), 140);
      }
      jadwalKedip();
    }, 2500 + Math.random() * 3500);
  })();

  function animasi(){
    requestAnimationFrame(animasi);
    if (!terlihat()) return;

    const tutup = kucing.classList.contains('tutup');
    const kotak = kucing.getBoundingClientRect();
    const pusatX = kotak.left + kotak.width / 2;
    const pusatY = kotak.top + kotak.height * 0.5;

    // Kepala: menoleh (miring + geser) ke arah cursor
    let tKepala = 0, tNaik = 0;
    if (titik && !tutup) {
      tKepala = batas((titik.x - pusatX) / (window.innerWidth / 2), -1, 1);
      tNaik   = batas((titik.y - pusatY) / (window.innerHeight / 2), -1, 1);
    }
    kini.kepala += (tKepala - kini.kepala) * HALUS;
    kini.naik   += (tNaik - kini.naik) * HALUS;
    // Saat bersuara: kepala terangkat & bergoyang mengikuti keras-pelan suara
    const eks = window.ekspresiMaskot || { level: 0 };
    const angkat = -7 * eks.level;
    const goyang = Math.sin(performance.now() / 70) * 3 * eks.level;
    kepala.setAttribute('transform',
      `translate(${(kini.kepala * 9).toFixed(2)} ${(kini.naik * 4 + angkat).toFixed(2)}) rotate(${(kini.kepala * 11 + goyang).toFixed(2)} 120 150)`);

    // Mata: tiap bola mata mengarah ke cursor dari posisinya sendiri
    iris.forEach((el, i) => {
      let tx = 0, ty = 0;
      if (titik && !tutup) {
        const r = mata[i].getBoundingClientRect();
        const dx = titik.x - (r.left + r.width / 2);
        const dy = titik.y - (r.top + r.height / 2);
        const jarak = Math.hypot(dx, dy) || 1;
        const kuat = Math.min(MAKS_IRIS, jarak / 25);
        tx = dx / jarak * kuat;
        ty = dy / jarak * kuat;
      }
      const m = kini.mata[i];
      m.x += (tx - m.x) * HALUS * 1.4;
      m.y += (ty - m.y) * HALUS * 1.4;
      el.setAttribute('transform', `translate(${m.x.toFixed(2)} ${m.y.toFixed(2)})`);
    });
  }
  animasi();
})();

// ============================================================
// MASKOT PANDA: klik = bersuara, ekspresi mengikuti suara
// Keras-pelan suara dibaca per bingkai, lalu menggerakkan mulut,
// mata (menyipit senang), pipi, telinga, dan kepala.
// Ganti suara: taruh file di folder "suara" lalu ubah nama di bawah.
// ============================================================
const SUARA_KUCING = 'suara/panda.mp3';

// Cadangan bentuk suara panda.mp3 (30 bingkai/detik), dipakai bila file
// tidak bisa dianalisis (cth. aplikasi dibuka langsung dari file://)
const AMPLOP_CADANGAN = [0,0,0,0,0,.11,.23,.37,.5,.74,.97,1,.89,.76,.55,.26,.1,.04,.01,.01,0,0,0,0,0,0,0,0,0,0,0,0,0,0];

window.ekspresiMaskot = { level: 0, senang: 0 };

(function maskotBersuara(){
  const maskot = document.getElementById('loginCat');
  if (!maskot) return;
  const eks = window.ekspresiMaskot;
  const mulutO = maskot.querySelector('.panda-mulut');
  const mulutTutup = maskot.querySelector('.cat-mulut-tutup');
  const pipi = [...maskot.querySelectorAll('.panda-pipi')];
  const telinga = [...maskot.querySelectorAll('.panda-telinga')];
  const kelopak = [...maskot.querySelectorAll('.cat-lid')];

  let ac = null, buffer = null, amplop = null, fps = 60;
  let mulai = 0, sumber = null, audioEl = null, aktif = false, terakhir = 0;

  // Siapkan file suara: unduh sekali, nanti dianalisis saat klik pertama
  let unduhan = null;
  if (SUARA_KUCING) {
    unduhan = fetch(SUARA_KUCING).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).catch(() => null);
  }

  function hitungAmplop(buf){
    const data = buf.getChannelData(0);
    const langkah = Math.floor(buf.sampleRate / fps);
    const hasil = [];
    for (let i = 0; i < data.length; i += langkah) {
      let jumlah = 0;
      const akhir = Math.min(data.length, i + langkah * 2);
      for (let j = i; j < akhir; j++) jumlah += data[j] * data[j];
      hasil.push(Math.sqrt(jumlah / Math.max(1, akhir - i)));
    }
    const maks = Math.max(...hasil) || 1;
    return hasil.map(v => v / maks);
  }

  async function siapkan(){
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') await ac.resume();
    if (buffer || !unduhan) return;
    const data = await unduhan;
    if (!data) return;
    try {
      buffer = await ac.decodeAudioData(data.slice(0));
      amplop = hitungAmplop(buffer);
    } catch (e) { buffer = null; }
  }

  async function bersuara(){
    const sekarang = Date.now();
    if (sekarang - terakhir < 300) return;
    terakhir = sekarang;
    await siapkan();

    if (buffer) {
      // Jalur utama: suara diputar & dianalisis dengan Web Audio
      try { sumber && sumber.stop(); } catch (e) {}
      sumber = ac.createBufferSource();
      sumber.buffer = buffer;
      sumber.connect(ac.destination);
      mulai = ac.currentTime;
      sumber.start();
      fps = 60;
    } else if (SUARA_KUCING) {
      // Cadangan: putar lewat <audio>, ekspresi dari bentuk suara yang tersimpan
      audioEl = new Audio(SUARA_KUCING);
      audioEl.play().catch(() => {});
      amplop = AMPLOP_CADANGAN; fps = 30;
      buffer = null;
    }
    if (!aktif) { aktif = true; requestAnimationFrame(langkahAnimasi); }
  }

  function waktuPutar(){
    if (sumber && buffer) return ac.currentTime - mulai;
    if (audioEl) return audioEl.currentTime;
    return Infinity;
  }

  function langkahAnimasi(){
    const t = waktuPutar();
    const idx = Math.floor(t * fps);
    const selesai = !amplop || idx >= amplop.length;
    const target = selesai ? 0 : (amplop[idx] || 0);

    // Naik cepat, turun lembut, supaya terasa alami
    eks.level += (target - eks.level) * (target > eks.level ? 0.55 : 0.25);
    if (eks.level > 0.55) eks.senang = 1;
    if (selesai) eks.senang = Math.max(0, eks.senang - 0.035);

    terapkan();

    if (selesai && eks.level < 0.01 && eks.senang <= 0) {
      eks.level = 0; eks.senang = 0; aktif = false; terapkan(true);
      return;
    }
    requestAnimationFrame(langkahAnimasi);
  }

  function terapkan(reset){
    const L = eks.level;
    // Mulut: membulat "o" dan membuka sesuai kerasnya suara
    if (L > 0.05) {
      mulutO.setAttribute('opacity', '1');
      mulutO.setAttribute('rx', (5 + 4 * L).toFixed(2));
      mulutO.setAttribute('ry', (1.5 + 8 * L).toFixed(2));
      mulutTutup.setAttribute('opacity', '0');
    } else {
      mulutO.setAttribute('opacity', '0');
      mulutTutup.setAttribute('opacity', '1');
    }
    // Pipi merona lebih kuat
    pipi.forEach(p => p.setAttribute('opacity', (0.4 + 0.45 * Math.max(L, eks.senang * 0.6)).toFixed(2)));
    // Telinga bergoyang
    telinga.forEach(g => {
      const arah = parseFloat(g.dataset.arah);
      g.setAttribute('transform', `rotate(${(arah * 12 * L).toFixed(2)} ${g.dataset.cx} ${g.dataset.cy})`);
    });
    // Mata menyipit senang (^ ^)
    const sipit = Math.min(0.55, L * 0.6 + eks.senang * 0.4);
    kelopak.forEach(k => { k.style.transform = reset ? '' : `scaleY(${sipit.toFixed(3)})`; });
  }

  maskot.querySelectorAll('#catHead, .cat-paw').forEach(el => el.addEventListener('click', bersuara));
  window.kucingMeong = bersuara; // untuk uji
})();

// ============================================================
// SPLASH LOGO: logo Laxmi tampil di tengah, lalu terbang dan
// menempel di logo card login. Klik di mana saja untuk melewati.
// ============================================================
(function splashLogo(){
  const b = document.body;
  const splash = document.getElementById('splash');
  if (!splash || !b.classList.contains('sedang-splash')) { splash?.remove(); return; }

  const bingkai = document.getElementById('splashBingkai');
  const kartu = document.querySelector('.login-card');
  const logoKartu = document.querySelector('.brand-center .app-logo');
  let selesaiSudah = false;
  const timer = [];

  function selesai(){
    if (selesaiSudah) return;
    selesaiSudah = true;
    timer.forEach(clearTimeout);
    b.classList.remove('sedang-splash', 'tahan-kartu', 'tahan-tokoh', 'sembunyi-logo');
    splash.remove();
  }
  splash.addEventListener('click', selesai);

  // 1) Logo tampil ~1,3 detik, lalu latar memudar dan card masuk
  timer.push(setTimeout(() => {
    splash.classList.add('terbang', 'pudar');
    b.classList.remove('tahan-kartu');

    // 2) Setelah card diam di tempatnya, logo terbang ke logo card
    timer.push(setTimeout(() => {
      const dari = bingkai.getBoundingClientRect();
      const ke = logoKartu.getBoundingClientRect();
      if (!ke.width || !dari.width) { selesai(); return; }
      const dx = (ke.left + ke.width / 2) - (dari.left + dari.width / 2);
      const dy = (ke.top + ke.height / 2) - (dari.top + dari.height / 2);
      const skala = ke.width / dari.width;

      const anim = bingkai.animate([
        { transform: 'translate(0, 0) scale(1)', borderRadius: '18px', boxShadow: getComputedStyle(bingkai).boxShadow },
        { transform: `translate(${dx}px, ${dy}px) scale(${skala})`, borderRadius: '4px', boxShadow: '0 0 0 0 rgba(0,0,0,0)' },
      ], { duration: 750, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' });

      // 3) Mendarat: tukar dengan logo card asli, lalu kucing muncul
      anim.onfinish = selesai;
    }, 650));
  }, 1300));
})();
