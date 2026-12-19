import test from 'node:test';
import assert from 'node:assert/strict';
import { createChat, getKnowledge } from '../src/chat.js';

const kuota = (hasil, log) => ({ idFromName: () => 'id', get: () => ({ fetch: async (url, init) => { const b = JSON.parse(init.body); log?.push(b); return new Response(JSON.stringify(typeof hasil === 'function' ? hasil(b) : hasil)); } }) });
const OK = { ok: true, sisa: 149, reset: '2026-12-20T00:00:00+07:00' };
const req = body => new Request('https://w/chat', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
const ctxOf = (log, env = {}) => ({ who: { uid: 'u', email: 'a@b.co' }, token: 'T', env: { KUOTA: kuota(OK, log), ...env }, ctx: {} });
async function* peristiwa(...e) { for (const x of e) yield x; }
const teksSse = async r => await r.text();

test('isi bukan JSON ke 400 dan tanpa memakai kuota', async () => {
  const log = []; const chat = createChat({ streamChat: () => peristiwa(), getKnowledge: async () => 'K' });
  const r = await chat(req('{rusak'), ctxOf(log));
  assert.equal(r.status, 400); assert.equal(log.length, 0);
});
test('messages kosong atau mode asing ke 400', async () => {
  const chat = createChat({ streamChat: () => peristiwa(), getKnowledge: async () => 'K' });
  assert.equal((await chat(req({ mode: 'ringkas', messages: [] }), ctxOf([]))).status, 400);
  assert.equal((await chat(req({ mode: 'ngawur', messages: [{ role: 'user', content: 'a' }] }), ctxOf([]))).status, 400);
});
test('isi terlalu besar ke 413', async () => {
  const chat = createChat({ streamChat: () => peristiwa(), getKnowledge: async () => 'K' });
  const r = await chat(req({ mode: 'ringkas', messages: [{ role: 'user', content: 'x'.repeat(1_600_000) }] }), ctxOf([]));
  assert.equal(r.status, 413);
});
test('kuota habis ke 429 dengan reset dan LLM tidak dipanggil', async () => {
  let dipanggil = 0; const chat = createChat({ streamChat: () => { dipanggil++; return peristiwa(); }, getKnowledge: async () => 'K' });
  const c = ctxOf([]); c.env.KUOTA = kuota({ ok: false, sisa: 0, reset: '2026-12-20T00:00:00+07:00' });
  const r = await chat(req({ mode: 'ringkas', messages: [{ role: 'user', content: 'a' }] }), c);
  assert.equal(r.status, 429); const j = await r.json(); assert.equal(j.code, 'kuota_habis'); assert.equal(j.reset, '2026-12-20T00:00:00+07:00'); assert.equal(dipanggil, 0);
});
test('berhasil: SSE berisi acara, biaya 1 dibebankan di awal', async () => {
  const log = []; const chat = createChat({ streamChat: () => peristiwa({ type: 'text', delta: 'Hai' }, { type: 'done', cost: 0, produced: [], awaitingClient: false }), getKnowledge: async () => 'K' });
  const r = await chat(req({ mode: 'ringkas', messages: [{ role: 'user', content: 'a' }] }), ctxOf(log));
  assert.equal(r.headers.get('content-type'), 'text/event-stream');
  const t = await teksSse(r);
  assert.match(t, /data: \{"type":"text","delta":"Hai"\}\n\n/); assert.match(t, /"type":"done"/);
  assert.deepEqual(log, [{ cost: 1 }]);
});
test('biaya tool 5 menambah 4 lewat force', async () => {
  const log = []; const chat = createChat({ streamChat: () => peristiwa({ type: 'done', cost: 5, produced: [], awaitingClient: false }), getKnowledge: async () => 'K' });
  await teksSse(await chat(req({ mode: 'mendalam', messages: [{ role: 'user', content: 'a' }] }), ctxOf(log)));
  assert.deepEqual(log, [{ cost: 1 }, { cost: 4, force: true }]);
});
test('galat dari streamChat diteruskan sebagai acara error', async () => {
  const chat = createChat({ streamChat: () => peristiwa({ type: 'error', code: 'llm_http_401', message: 'x' }), getKnowledge: async () => 'K' });
  const t = await teksSse(await chat(req({ mode: 'ringkas', messages: [{ role: 'user', content: 'a' }] }), ctxOf([])));
  assert.match(t, /"code":"llm_http_401"/);
});
test('pengecualian di dalam aliran menjadi acara error, bukan putus diam-diam', async () => {
  const chat = createChat({ streamChat: async function* () { throw new Error('meledak'); }, getKnowledge: async () => 'K' });
  const t = await teksSse(await chat(req({ mode: 'ringkas', messages: [{ role: 'user', content: 'a' }] }), ctxOf([])));
  assert.match(t, /"type":"error"/); assert.match(t, /meledak/);
});
test('getKnowledge mengambil pengetahuan.md; salinan lama dipakai bila penyegaran gagal', async () => {
  const { getKnowledge: gk } = await import('../src/chat.js?salinan');
  assert.equal(await gk(async () => new Response('ISI', { status: 200 }), 0), 'ISI');
  assert.equal(await gk(async () => new Response('', { status: 500 }), 10_000_000), 'ISI');
});
test('getKnowledge memakai teks cadangan bila belum pernah berhasil', async () => {
  const { getKnowledge: gk } = await import('../src/chat.js?cadangan');
  assert.match(await gk(async () => { throw new Error('mati'); }, 0), /REDCO/);
});
