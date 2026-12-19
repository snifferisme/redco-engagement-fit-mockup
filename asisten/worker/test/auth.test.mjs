import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyIdToken, isAdmin, AuthError } from '../src/auth.js';
import { PROJECT, NOW, jwks, makeToken } from './helpers.mjs';

const opts = async () => { const k = await jwks(); return { projectId: PROJECT, fetchKeys: async () => k, now: () => NOW }; };

test('token sah menghasilkan uid dan email', async () => {
  assert.deepEqual(await verifyIdToken(await makeToken(), await opts()), { uid: 'uid-1', email: 'peneliti@example.com' });
});
const buruk = {
  'aud salah': () => makeToken({ aud: 'proyek-lain' }),
  'iss salah': () => makeToken({ iss: 'https://securetoken.google.com/proyek-lain' }),
  'kedaluwarsa': () => makeToken({ exp: NOW / 1000 - 1 }),
  'email belum terverifikasi': () => makeToken({ email_verified: false }),
  'tanpa email': () => makeToken({ email: undefined }),
  'tanda tangan rusak': () => makeToken({}, { tamper: true }),
  'kid tidak dikenal': () => makeToken({}, { kid: 'tidak-ada' })
};
for (const [nama, buat] of Object.entries(buruk)) {
  test('ditolak 401: ' + nama, async () => {
    await assert.rejects(async () => verifyIdToken(await buat(), await opts()), e => e instanceof AuthError && e.status === 401);
  });
}
test('ditolak 401: bukan JWT', async () => {
  await assert.rejects(async () => verifyIdToken('bukan-token', await opts()), e => e instanceof AuthError && e.status === 401);
});

test('isAdmin membaca admins/{email} dengan ID token pengguna', async () => {
  let dipanggil;
  const f = async (url, init) => { dipanggil = { url, init }; return new Response('{}', { status: 200 }); };
  assert.equal(await isAdmin('Peneliti@Example.com', 'IDTOKEN', f), true);
  assert.match(dipanggil.url, /\/projects\/redco-engagement-fit\/databases\/\(default\)\/documents\/admins\/peneliti%40example\.com$/);
  assert.equal(dipanggil.init.headers.authorization, 'Bearer IDTOKEN');
});
test('isAdmin false untuk 403 dan 404', async () => {
  for (const status of [403, 404]) assert.equal(await isAdmin('a@b.co', 't', async () => new Response('{}', { status })), false);
});

import { readFileSync } from 'node:fs';
test('auth.js tidak memakai Buffer (tidak ada di Cloudflare Workers tanpa nodejs_compat)', () => {
  assert.doesNotMatch(readFileSync(new URL('../src/auth.js', import.meta.url), 'utf8'), /\bBuffer\b/);
});
test('verifyIdToken menerima token sah walau Buffer tidak tersedia', async () => {
  const token = await makeToken(), o = await opts();
  const B = globalThis.Buffer; delete globalThis.Buffer;
  try { assert.deepEqual(await verifyIdToken(token, o), { uid: 'uid-1', email: 'peneliti@example.com' }); }
  finally { globalThis.Buffer = B; }
});
