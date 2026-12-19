// Definisi tool (format fungsi OpenAI) dan eksekusi tool server (ambil_data, baca_kode).
import { PROJECT_ID } from './auth.js';

export const ROUTES = ['survei', 'profil', 'uji', 'metode', 'users'];
const SITE = 'https://redco.biz.id/';
const MIN_RESPONDEN = 5;
export const MAX_KODE_DEFAULT = 220_000;

export const TOOL_DEFS = [
  { type: 'function', function: { name: 'navigasi', description: 'Buka satu halaman aplikasi REDCO untuk pengguna. Halaman: survei (isi survei), profil (profil pegawai), uji (uji kebijakan), metode (tentang metode), users (kelola pengguna).', parameters: { type: 'object', properties: { rute: { type: 'string', enum: ROUTES } }, required: ['rute'] } } },
  { type: 'function', function: { name: 'buat_gambar', description: 'Tampilkan satu gambar (diagram, alur, atau bagan) kepada pengguna. Isi dengan SVG lengkap: wajib punya atribut viewBox, tanpa script, tanpa foreignObject, tanpa atribut on*, dan tanpa rujukan ke alamat luar. Maksimal 200 KB.', parameters: { type: 'object', properties: { judul: { type: 'string' }, svg: { type: 'string' } }, required: ['judul', 'svg'] } } },
  { type: 'function', function: { name: 'ambil_data', description: 'Ambil ringkasan agregat kebutuhan pegawai (rata-rata kondisi, kepentingan, selisih per pilar dan per generasi) dari dokumen agregat. Tidak pernah mengembalikan jawaban perorangan. Kelompok di bawah 5 responden ditandai disembunyikan.', parameters: { type: 'object', properties: { tahun: { type: 'integer', description: 'Tahun survei, mis. 2026' }, instansi: { type: 'string', description: 'Nama instansi; kosong berarti semua instansi' }, generasi: { type: 'string', enum: ['X', 'Y', 'Z'] } }, required: ['tahun'] } } },
  { type: 'function', function: { name: 'baca_kode', description: 'Baca kode sumber aplikasi (index.html dan panel asisten). Panggil hanya bila pertanyaan menyangkut kode, rumus, atau cara kerja internal aplikasi; mahal.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'daftar_users', description: 'Daftar akun peneliti (admins) dan responden (invited) beserta perannya. Dijalankan di browser pengguna.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'lihat_pegawai', description: 'Lihat jumlah pegawai yang dicatat untuk satu instansi (penyebut tingkat partisipasi).', parameters: { type: 'object', properties: { instansi: { type: 'string' } }, required: ['instansi'] } } },
  { type: 'function', function: { name: 'atur_pegawai', description: 'Usulkan perubahan jumlah pegawai satu instansi. Pengguna harus menyetujui di kartu konfirmasi sebelum tersimpan.', parameters: { type: 'object', properties: { instansi: { type: 'string' }, total: { type: 'integer' } }, required: ['instansi', 'total'] } } },
  { type: 'function', function: { name: 'kelola_user', description: 'Usulkan perubahan akun: tambah, ubah_peran, atau hapus satu email. Admin hanya boleh mengelola respondent. Pengguna harus menyetujui di kartu konfirmasi.', parameters: { type: 'object', properties: { aksi: { type: 'string', enum: ['tambah', 'ubah_peran', 'hapus'] }, email: { type: 'string' }, peran: { type: 'string', enum: ['owner', 'admin', 'respondent'] } }, required: ['aksi', 'email'] } } },
  { type: 'function', function: { name: 'lihat_jawaban_saya', description: 'Lihat jawaban survei milik peneliti yang sedang login (bukan jawaban orang lain). Dijalankan di browser.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'jawaban_saya', description: 'Usulkan penghapusan jawaban survei milik peneliti sendiri. Pengguna harus menyetujui di kartu konfirmasi.', parameters: { type: 'object', properties: { aksi: { type: 'string', enum: ['hapus'] } }, required: ['aksi'] } } },
  { type: 'function', function: { name: 'daftar_riwayat_uji', description: 'Daftar naskah di riwayat uji kebijakan tahun ini (judul dan instansi).', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'hapus_riwayat_uji', description: 'Usulkan penghapusan satu naskah dari riwayat uji kebijakan berdasarkan judulnya. Pengguna harus menyetujui di kartu konfirmasi.', parameters: { type: 'object', properties: { judul: { type: 'string' } }, required: ['judul'] } } }
];

// Tool yang dijalankan di browser (termasuk baca dan tulis dengan kartu). Worker tidak pernah menulis data.
export const CLIENT_TOOLS = new Set(['navigasi', 'buat_gambar', 'daftar_users', 'lihat_pegawai', 'atur_pegawai', 'kelola_user', 'lihat_jawaban_saya', 'jawaban_saya', 'daftar_riwayat_uji', 'hapus_riwayat_uji']);

export function decodeFirestore(v) {
  if (v == null || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeFirestore);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decodeFirestore(x)]));
  if ('fields' in v) return Object.fromEntries(Object.entries(v.fields).map(([k, x]) => [k, decodeFirestore(x)]));
  return v;
}

const ok = (obj, cost = 0) => ({ content: typeof obj === 'string' ? obj : JSON.stringify(obj), isError: false, cost });
const err = (msg, cost = 0) => ({ content: msg, isError: true, cost });

async function ambilData(input, { idToken, fetchFn }) {
  const tahun = Number(input.tahun);
  if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) return err('tahun tidak valid');
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/agregat/${tahun}`;
  const r = await fetchFn(url, { headers: { authorization: 'Bearer ' + idToken } });
  if (r.status === 404) return err(`Belum ada data agregat tahun ${tahun}.`);
  if (!r.ok) return err(`Gagal membaca data agregat (HTTP ${r.status}).`);
  const d = decodeFirestore(await r.json());
  const groups = d.groups || {};
  const key = input.instansi ? String(input.instansi).trim().toLowerCase() : '*';
  const g = groups[key];
  if (!g) return err('Instansi tidak ditemukan. Yang tersedia: ' + Object.values(groups).map(x => x.label).join('; '));
  const cell = c => (c && c.n >= MIN_RESPONDEN ? c : { n: c?.n ?? 0, disembunyikan: true, alasan: `di bawah ${MIN_RESPONDEN} responden` });
  const gens = input.generasi ? [input.generasi] : Object.keys(g.gen || {});
  const generasi = Object.fromEntries(gens.filter(x => g.gen?.[x]).map(x => [x, cell(g.gen[x])]));
  return ok({ tahun: d.tahun, kelompok: g.label, n: g.n, simulasi: !!g.sim, semua: cell(g.all), generasi, diperbarui: d.diperbarui });
}

async function bacaKode({ fetchFn, maxChars = MAX_KODE_DEFAULT }) {
  const files = [['index.html', SITE + 'index.html'], ['asisten/panel.js', SITE + 'asisten/panel.js']];
  let out = '', dipotong = false;
  for (const [nama, url] of files) {
    const r = await fetchFn(url);
    if (r.status === 404) { out += `=== ${nama} ===\n(berkas belum ada)\n`; continue; }
    if (!r.ok) return err(`Gagal mengambil ${nama} (HTTP ${r.status}).`);
    out += `=== ${nama} ===\n${await r.text()}\n`;
  }
  if (out.length > maxChars) { out = out.slice(0, maxChars); dipotong = true; }
  if (dipotong) out += '\n(dipotong: kode lebih panjang dari batas konteks)';
  return ok(out, 5);
}

export async function runServerTool(name, input, ctx) {
  try {
    if (name === 'ambil_data') return await ambilData(input || {}, ctx);
    if (name === 'baca_kode') return await bacaKode(ctx);
    return err(`Tool ${name} tidak dijalankan di server.`);
  } catch (e) { return err('Galat tool: ' + (e?.message || e)); }
}
