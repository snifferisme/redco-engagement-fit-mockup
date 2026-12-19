import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_DEFS, CLIENT_TOOLS, runServerTool, decodeFirestore, ROUTES } from '../src/tools.js';

const fs = v => ({ stringValue: v });
const num = v => ({ doubleValue: v });
const map = f => ({ mapValue: { fields: f } });
const AGG = { fields: {
  tahun: { integerValue: '2026' }, n: { integerValue: '12' },
  groups: map({
    '*': map({ label: fs('Semua instansi (data nyata)'), n: { integerValue: '12' }, all: map({ n: { integerValue: '12' }, cond: map({ 1: num(3.5) }) }), gen: map({ X: map({ n: { integerValue: '3' } }), Y: map({ n: { integerValue: '9' }, cond: map({ 1: num(3.2) }) }), Z: map({ n: { integerValue: '0' } }) }) }),
    'kementerian contoh': map({ label: fs('Kementerian Contoh'), n: { integerValue: '12' }, all: map({ n: { integerValue: '12' }, cond: map({ 1: num(3.5) }) }), gen: map({ X: map({ n: { integerValue: '3' } }), Y: map({ n: { integerValue: '9' }, cond: map({ 1: num(3.2) }) }) }) })
  })
} };

const ctx = (fetchFn, extra = {}) => ({ idToken: 'IDT', fetchFn, ...extra });

test('decodeFirestore mengubah nilai bertipe menjadi nilai biasa', () => {
  assert.deepEqual(decodeFirestore(map({ a: { integerValue: '5' }, b: fs('x'), c: { booleanValue: true }, d: { arrayValue: { values: [num(1.5)] } }, e: { nullValue: null } })), { a: 5, b: 'x', c: true, d: [1.5], e: null });
});

test('ambil_data hanya membaca agregat dengan ID token pengguna', async () => {
  let url, init;
  const f = async (u, i) => { url = u; init = i; return new Response(JSON.stringify(AGG), { status: 200 }); };
  const r = await runServerTool('ambil_data', { tahun: 2026 }, ctx(f));
  assert.equal(r.isError, false); assert.equal(r.cost, 0);
  assert.match(url, /\/documents\/agregat\/2026$/); assert.doesNotMatch(url, /survei/);
  assert.equal(init.headers.authorization, 'Bearer IDT');
});

test('ambil_data memilih kelompok instansi tanpa peduli huruf besar', async () => {
  const f = async () => new Response(JSON.stringify(AGG), { status: 200 });
  const r = JSON.parse((await runServerTool('ambil_data', { tahun: 2026, instansi: 'Kementerian Contoh' }, ctx(f))).content);
  assert.equal(r.kelompok, 'Kementerian Contoh'); assert.equal(r.n, 12);
});

test('ambil_data menandai sel di bawah 5 responden sebagai disembunyikan', async () => {
  const f = async () => new Response(JSON.stringify(AGG), { status: 200 });
  const r = JSON.parse((await runServerTool('ambil_data', { tahun: 2026 }, ctx(f))).content);
  assert.equal(r.generasi.X.disembunyikan, true); assert.equal(r.generasi.Y.disembunyikan, undefined);
});

test('ambil_data dapat dibatasi ke satu generasi', async () => {
  const f = async () => new Response(JSON.stringify(AGG), { status: 200 });
  const r = JSON.parse((await runServerTool('ambil_data', { tahun: 2026, generasi: 'Y' }, ctx(f))).content);
  assert.deepEqual(Object.keys(r.generasi), ['Y']);
});

test('ambil_data dengan instansi tak dikenal menyebut daftar yang ada', async () => {
  const f = async () => new Response(JSON.stringify(AGG), { status: 200 });
  const r = await runServerTool('ambil_data', { tahun: 2026, instansi: 'tidak ada' }, ctx(f));
  assert.equal(r.isError, true); assert.match(r.content, /Kementerian Contoh/);
});

test('ambil_data galat HTTP menjadi isError', async () => {
  const r = await runServerTool('ambil_data', { tahun: 2026 }, ctx(async () => new Response('{}', { status: 403 })));
  assert.equal(r.isError, true); assert.match(r.content, /403/);
});

test('ambil_data menolak tahun tidak wajar', async () => {
  const r = await runServerTool('ambil_data', { tahun: 'abc' }, ctx(async () => { throw new Error('tidak boleh dipanggil'); }));
  assert.equal(r.isError, true);
});

test('baca_kode mengembalikan index.html dan panel.js bertanda nama berkas dengan biaya 5', async () => {
  const urls = [];
  const f = async u => { urls.push(u); return new Response(u.endsWith('index.html') ? '<html>A</html>' : 'export const B=1', { status: 200 }); };
  const r = await runServerTool('baca_kode', {}, ctx(f));
  assert.equal(r.cost, 5); assert.equal(r.isError, false);
  assert.deepEqual(urls, ['https://redco.biz.id/index.html', 'https://redco.biz.id/asisten/panel.js']);
  assert.match(r.content, /=== index\.html ===\n<html>A<\/html>/); assert.match(r.content, /=== asisten\/panel\.js ===/);
});

test('baca_kode memotong isi yang melewati batas dan memberi catatan', async () => {
  const f = async () => new Response('x'.repeat(1000), { status: 200 });
  const r = await runServerTool('baca_kode', {}, ctx(f, { maxChars: 500 }));
  assert.ok(r.content.length < 900); assert.match(r.content, /dipotong/);
});

test('baca_kode tetap berhasil bila panel.js belum ada (404)', async () => {
  const f = async u => u.endsWith('panel.js') ? new Response('', { status: 404 }) : new Response('<html/>', { status: 200 });
  const r = await runServerTool('baca_kode', {}, ctx(f));
  assert.equal(r.isError, false); assert.match(r.content, /belum ada/);
});

test('tool klien ditolak oleh runServerTool', async () => {
  for (const n of ['navigasi', 'buat_gambar']) assert.equal((await runServerTool(n, {}, ctx(async () => null))).isError, true);
});

test('TOOL_DEFS memuat tool baca, tulis, dan tool klien yang sama dengan CLIENT_TOOLS', () => {
  const nama = TOOL_DEFS.map(t => t.function.name).sort();
  assert.deepEqual(nama, ['ambil_data', 'atur_pegawai', 'baca_kode', 'buat_gambar', 'daftar_riwayat_uji', 'daftar_users', 'hapus_riwayat_uji', 'jawaban_saya', 'kelola_user', 'lihat_jawaban_saya', 'lihat_pegawai', 'navigasi']);
  assert.deepEqual([...CLIENT_TOOLS].sort(), nama.filter(n => !['ambil_data', 'baca_kode'].includes(n)));
  const ru = TOOL_DEFS.find(t => t.function.name === 'kelola_user').function.parameters;
  assert.deepEqual(ru.properties.aksi.enum, ['tambah', 'ubah_peran', 'hapus']);
  assert.deepEqual(ru.required, ['aksi', 'email']);
  assert.deepEqual(ROUTES, ['survei', 'profil', 'uji', 'metode', 'users']);
  assert.deepEqual(TOOL_DEFS.find(t => t.function.name === 'navigasi').function.parameters.properties.rute.enum, ROUTES);
  assert.match(TOOL_DEFS.find(t => t.function.name === 'buat_gambar').function.description, /viewBox/);
});
