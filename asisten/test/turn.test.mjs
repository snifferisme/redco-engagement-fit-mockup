import test from 'node:test';
import assert from 'node:assert/strict';
import { sseEvents, runTurn } from '../turn.js';

const enc = new TextEncoder();
const sse = evs => new Response(new ReadableStream({ start(c) { for (const e of evs) c.enqueue(enc.encode('data: ' + JSON.stringify(e) + '\n\n')); c.close(); } }), { status: 200 });
const hasil = (...r) => { let i = 0; const log = []; return { log, post: async (msgs, mode) => { log.push({ msgs: JSON.parse(JSON.stringify(msgs)), mode }); return r[i++]; } }; };
const done = (produced, awaitingClient = false) => ({ type: 'done', cost: 0, produced, awaitingClient });
const A = c => ({ role: 'assistant', content: c });

test('sseEvents mengurai acara walau potongan terbelah di tengah', async () => {
  const s = 'data: {"type":"text","delta":"Halo"}\n\ndata: {"type":"done"}\n\n';
  const r = new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(s.slice(0, 20))); c.enqueue(enc.encode(s.slice(20))); c.close(); } }));
  const got = []; for await (const e of sseEvents(r)) got.push(e);
  assert.deepEqual(got.map(e => e.type), ['text', 'done']);
});

test('giliran sederhana: teks diteruskan ke onEvent dan produced dikembalikan', async () => {
  const { post } = hasil(sse([{ type: 'text', delta: 'Ha' }, done([A('Ha')])]));
  const seen = [];
  const r = await runTurn({ mode: 'ringkas', messages: [{ role: 'user', content: 'x' }], post, handleClientTool: async () => '', onEvent: e => seen.push(e.type) });
  assert.deepEqual(r, { ok: true, produced: [A('Ha')] }); assert.deepEqual(seen, ['text']);
});

test('tool klien: dijalankan, hasilnya dikirim sebagai pesan tool pada permintaan berikutnya', async () => {
  const tc = { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'navigasi', arguments: '{"rute":"profil"}' } }] };
  const { post, log } = hasil(sse([{ type: 'tool_client', id: 'c1', name: 'navigasi', input: { rute: 'profil' } }, done([tc], true)]), sse([{ type: 'text', delta: 'Sudah' }, done([A('Sudah')])]));
  const dipanggil = [];
  const r = await runTurn({ mode: 'ringkas', messages: [{ role: 'user', content: 'buka profil' }], post, handleClientTool: async e => { dipanggil.push(e.name); return 'Halaman dibuka.'; }, onEvent() {} });
  assert.deepEqual(dipanggil, ['navigasi']);
  assert.equal(log.length, 2);
  assert.deepEqual(log[1].msgs.at(-1), { role: 'tool', tool_call_id: 'c1', content: 'Halaman dibuka.' });
  assert.deepEqual(r.produced.map(m => m.role), ['assistant', 'tool', 'assistant']);
});

test('HTTP 429: galat kuota dengan kode dan waktu reset, tanpa produced', async () => {
  const { post } = hasil(new Response(JSON.stringify({ code: 'kuota_habis', message: 'Habis', reset: 'R' }), { status: 429 }));
  const r = await runTurn({ mode: 'ringkas', messages: [], post, handleClientTool: async () => '', onEvent() {} });
  assert.equal(r.ok, false); assert.equal(r.error.code, 'kuota_habis'); assert.equal(r.error.reset, 'R'); assert.equal(r.produced, undefined);
});

test('HTTP galat dengan badan bukan JSON tetap menjadi galat terbaca', async () => {
  const { post } = hasil(new Response('Bad gateway', { status: 502 }));
  const r = await runTurn({ mode: 'ringkas', messages: [], post, handleClientTool: async () => '', onEvent() {} });
  assert.equal(r.ok, false); assert.equal(r.error.code, 'http_502'); assert.match(r.error.message, /Bad gateway/);
});

test('acara error di aliran setelah tool klien: galat membawa produced yang sudah terkumpul (aksi klien tidak hilang)', async () => {
  const tc = { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'navigasi', arguments: '{}' } }] };
  const { post } = hasil(sse([{ type: 'tool_client', id: 'c1', name: 'navigasi', input: {} }, done([tc], true)]), sse([{ type: 'error', code: 'llm_http_401', message: 'ditolak' }]));
  const r = await runTurn({ mode: 'ringkas', messages: [{ role: 'user', content: 'x' }], post, handleClientTool: async () => 'ok', onEvent() {} });
  assert.equal(r.ok, false); assert.equal(r.error.code, 'llm_http_401');
  assert.deepEqual(r.produced.map(m => m.role), ['assistant', 'tool']);
});

test('aliran berakhir tanpa done menjadi galat aliran_putus', async () => {
  const { post } = hasil(sse([{ type: 'text', delta: 'sebagian' }]));
  const r = await runTurn({ mode: 'ringkas', messages: [], post, handleClientTool: async () => '', onEvent() {} });
  assert.equal(r.ok, false); assert.equal(r.error.code, 'aliran_putus');
});

test('jaringan putus saat post menjadi galat jaringan', async () => {
  const r = await runTurn({ mode: 'ringkas', messages: [], post: async () => { throw new Error('offline'); }, handleClientTool: async () => '', onEvent() {} });
  assert.equal(r.error.code, 'jaringan'); assert.match(r.error.message, /offline/);
});

test('lanjutan tool klien dibatasi 4 kali', async () => {
  const tc = { role: 'assistant', content: null, tool_calls: [{ id: 'c', type: 'function', function: { name: 'navigasi', arguments: '{}' } }] };
  const rs = Array.from({ length: 6 }, () => sse([{ type: 'tool_client', id: 'c', name: 'navigasi', input: {} }, done([tc], true)]));
  const { post, log } = hasil(...rs);
  const r = await runTurn({ mode: 'ringkas', messages: [{ role: 'user', content: 'x' }], post, handleClientTool: async () => 'ok', onEvent() {} });
  assert.equal(log.length, 4); assert.equal(r.error.code, 'putaran_klien_habis');
});

test('galat saat menjalankan tool klien menjadi isi pesan tool, bukan menghentikan giliran', async () => {
  const tc = { role: 'assistant', content: null, tool_calls: [{ id: 'c', type: 'function', function: { name: 'buat_gambar', arguments: '{}' } }] };
  const { post, log } = hasil(sse([{ type: 'tool_client', id: 'c', name: 'buat_gambar', input: {} }, done([tc], true)]), sse([done([A('maaf')])]));
  const r = await runTurn({ mode: 'ringkas', messages: [{ role: 'user', content: 'x' }], post, handleClientTool: async () => { throw new Error('SVG ditolak'); }, onEvent() {} });
  assert.equal(r.ok, true); assert.match(log[1].msgs.at(-1).content, /SVG ditolak/);
});

const TC = { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'kelola_user', arguments: '{}' } }] };
const run = (post, extra = {}) => runTurn({ mode: 'ringkas', messages: [{ role: 'user', content: 'x' }], post, handleClientTool: async () => 'Berhasil', onEvent() {}, ...extra });

test('balasan kosong diulang diam-diam dengan riwayat yang sama, lalu jawaban normal dipakai', async () => {
  const { post, log } = hasil(sse([done([A('')])]), sse([done([A('Halo!')])]));
  const r = await run(post);
  assert.equal(log.length, 2);
  assert.deepEqual(log[0].msgs, log[1].msgs);
  assert.deepEqual(r, { ok: true, produced: [A('Halo!')] });
});

test('balasan hanya penalaran (</think> tanpa isi) dianggap kosong', async () => {
  const { post, log } = hasil(sse([done([A('The user greets. Keep short.\n</think>')])]), sse([done([A('Hai.')])]));
  const r = await run(post);
  assert.equal(log.length, 2); assert.deepEqual(r.produced, [A('Hai.')]);
});

test('tetap kosong setelah 2 ulangan: ok dengan kosong:true dan tanpa pesan asisten kosong', async () => {
  const { post, log } = hasil(sse([done([A('')])]), sse([done([A('')])]), sse([done([A('')])]));
  const r = await run(post);
  assert.equal(log.length, 3);
  assert.equal(r.ok, true); assert.equal(r.kosong, true); assert.deepEqual(r.produced, []);
});

test('kosong setelah tool klien: pesan tool tetap tersimpan, jawaban akhir kosong dibuang, tool tidak dijalankan ulang', async () => {
  const dipanggil = [];
  const { post, log } = hasil(
    sse([{ type: 'tool_client', id: 'c1', name: 'kelola_user', input: {} }, done([TC], true)]),
    sse([done([A('')])]), sse([done([A('')])]), sse([done([A('')])]));
  const r = await run(post, { handleClientTool: async e => { dipanggil.push(e.name); return 'Berhasil'; } });
  assert.deepEqual(dipanggil, ['kelola_user']);
  assert.equal(r.ok, true); assert.equal(r.kosong, true);
  assert.deepEqual(r.produced.map(m => m.role), ['assistant', 'tool']);
  assert.deepEqual(log[3].msgs.slice(-2).map(m => m.role), ['assistant', 'tool']);
});

test('kosong setelah tool klien lalu pulih pada ulangan: ketiga pesan tersimpan berurutan', async () => {
  const { post } = hasil(
    sse([{ type: 'tool_client', id: 'c1', name: 'kelola_user', input: {} }, done([TC], true)]),
    sse([done([A('')])]), sse([done([A('Beres.')])]));
  const r = await run(post);
  assert.deepEqual(r.produced.map(m => m.role + ':' + (m.content ?? '')), ['assistant:', 'tool:Berhasil', 'assistant:Beres.']);
});

test('pesan asisten dengan tool_calls dan isi kosong bukan balasan kosong', async () => {
  const { post, log } = hasil(sse([{ type: 'tool_client', id: 'c1', name: 'kelola_user', input: {} }, done([TC], true)]), sse([done([A('Ok')])]));
  const r = await run(post);
  assert.equal(log.length, 2); assert.equal(r.kosong, undefined);
});

test('ulangan kosong tidak memakan jatah putaran tool klien', async () => {
  const { post } = hasil(
    sse([{ type: 'tool_client', id: 'c1', name: 'kelola_user', input: {} }, done([TC], true)]),
    sse([done([A('')])]), sse([done([A('')])]), sse([done([A('Akhirnya.')])]));
  const r = await run(post, { maxLanjut: 2 });
  assert.equal(r.ok, true); assert.equal(r.produced.at(-1).content, 'Akhirnya.');
});
