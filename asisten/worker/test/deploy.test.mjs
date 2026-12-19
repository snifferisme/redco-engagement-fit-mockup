import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMetadata, MODULES, ORIGINS } from '../deploy.mjs';

const env = { LLM_API_KEY: 'RAHASIA-123', LLM_BASE_URL: 'https://llm.example/v1', LLM_MODEL: 'model-x' };

test('kunci LLM hanya sebagai secret_text, tidak pernah plain_text', () => {
  const m = buildMetadata(env);
  const kunci = m.bindings.filter(b => b.text === 'RAHASIA-123');
  assert.equal(kunci.length, 1); assert.equal(kunci[0].type, 'secret_text'); assert.equal(kunci[0].name, 'LLM_API_KEY');
  assert.equal(m.bindings.filter(b => b.type === 'plain_text' && /RAHASIA/.test(b.text)).length, 0);
});
test('binding Durable Object KUOTA dan migrasi SQLite untuk kelas Kuota', () => {
  const m = buildMetadata(env);
  assert.deepEqual(m.bindings.find(b => b.name === 'KUOTA'), { type: 'durable_object_namespace', name: 'KUOTA', class_name: 'Kuota' });
  assert.deepEqual(m.migrations.new_sqlite_classes, ['Kuota']);
});
test('variabel publik dan CORS tanpa localhost', () => {
  const m = buildMetadata(env), val = n => m.bindings.find(b => b.name === n)?.text;
  assert.equal(val('LLM_BASE_URL'), 'https://llm.example/v1'); assert.equal(val('LLM_MODEL'), 'model-x');
  assert.equal(val('ALLOWED_ORIGINS'), ORIGINS.join(',')); assert.doesNotMatch(val('ALLOWED_ORIGINS'), /localhost/);
  assert.equal(m.main_module, 'index.js');
});
test('semua modul sumber terdaftar', () => assert.deepEqual([...MODULES].sort(), ['auth.js', 'chat.js', 'index.js', 'llm.js', 'quota.js', 'tools.js']));
test('buildMetadata menolak bila variabel wajib kosong', () => {
  assert.throws(() => buildMetadata({ ...env, LLM_API_KEY: '' }), /LLM_API_KEY/);
});

import { authHeaders } from '../deploy.mjs';
test('authHeaders: token ke Bearer', () => assert.deepEqual(authHeaders({ CF_API_TOKEN: 't' }), { authorization: 'Bearer t' }));
test('authHeaders: kunci global ke X-Auth-Email dan X-Auth-Key', () => assert.deepEqual(authHeaders({ CF_API_KEY: 'k', CF_EMAIL: 'a@b.co' }), { 'x-auth-email': 'a@b.co', 'x-auth-key': 'k' }));
test('authHeaders: kunci global tanpa email ditolak; tanpa apa pun ditolak', () => {
  assert.throws(() => authHeaders({ CF_API_KEY: 'k' }), /CF_EMAIL/);
  assert.throws(() => authHeaders({}), /CF_API_TOKEN/);
});
