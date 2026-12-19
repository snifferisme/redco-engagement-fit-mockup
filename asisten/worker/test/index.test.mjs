import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, corsHeaders } from '../src/index.js';
import { AuthError } from '../src/auth.js';

const env = { ALLOWED_ORIGINS: 'https://redco.biz.id,https://snifferisme.github.io' };
const mk = (over = {}) => {
  const calls = { chat: 0 };
  const deps = {
    verifyIdToken: async t => { if (t !== 'ok') throw new AuthError('bad', 401); return { uid: 'u', email: 'a@b.co' }; },
    isAdmin: async () => true,
    chat: async () => { calls.chat++; return new Response('data: {"type":"done"}\n\n', { headers: { 'content-type': 'text/event-stream' } }); },
    ...over
  };
  return { h: createHandler(deps), calls };
};
const post = (headers = {}) => new Request('https://w.example/chat', { method: 'POST', headers: { origin: 'https://redco.biz.id', 'content-type': 'application/json', ...headers }, body: '{}' });

test('GET /health ke 200 ok', async () => {
  const r = await mk().h(new Request('https://w.example/health'), env);
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true });
});
test('POST /chat tanpa Authorization ke 401', async () => {
  assert.equal((await mk().h(post(), env)).status, 401);
});
test('POST /chat token buruk ke 401', async () => {
  assert.equal((await mk().h(post({ authorization: 'Bearer buruk' }), env)).status, 401);
});
test('token sah tetapi bukan admin ke 403 dan chat tidak dipanggil', async () => {
  const { h, calls } = mk({ isAdmin: async () => false });
  assert.equal((await h(post({ authorization: 'Bearer ok' }), env)).status, 403);
  assert.equal(calls.chat, 0);
});
test('admin sah diteruskan ke chat', async () => {
  const { h, calls } = mk();
  const r = await h(post({ authorization: 'Bearer ok' }), env);
  assert.equal(r.status, 200); assert.equal(calls.chat, 1);
});
test('OPTIONS dari origin daftar putih ke 204 dengan CORS', async () => {
  const r = await mk().h(new Request('https://w.example/chat', { method: 'OPTIONS', headers: { origin: 'https://redco.biz.id' } }), env);
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'https://redco.biz.id');
});
test('origin lain tidak mendapat header CORS', async () => {
  const r = await mk().h(new Request('https://w.example/chat', { method: 'OPTIONS', headers: { origin: 'https://jahat.example' } }), env);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});
test('corsHeaders kosong untuk origin tak dikenal', () => {
  assert.deepEqual(corsHeaders('https://x.example', env), {});
});
test('rute tidak dikenal ke 404', async () => {
  assert.equal((await mk().h(new Request('https://w.example/lain'), env)).status, 404);
});

test('modul utama mengekspor Kuota dan menjawab /health lewat fetch bawaan', async () => {
  const mod = await import('../src/index.js');
  assert.equal(typeof mod.Kuota, 'function');
  const r = await mod.default.fetch(new Request('https://w.example/health'), env, {});
  assert.equal(r.status, 200);
});
test('/chat sungguhan terpasang: token palsu ke 401, bukan 501', async () => {
  const mod = await import('../src/index.js');
  const r = await mod.default.fetch(new Request('https://w.example/chat', { method: 'POST', headers: { authorization: 'Bearer bukan.jwt.valid' }, body: '{}' }), env, {});
  assert.equal(r.status, 401);
});
