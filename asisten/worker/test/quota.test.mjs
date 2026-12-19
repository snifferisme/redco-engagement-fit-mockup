import test from 'node:test';
import assert from 'node:assert/strict';
import { Kuota, hariWIB, resetWIB, BATAS_HARIAN } from '../src/quota.js';

const gudang = () => { const m = new Map(); return { storage: { get: async k => { await new Promise(r => setTimeout(r, 0)); return m.get(k); }, put: async (k, v) => { await new Promise(r => setTimeout(r, 0)); m.set(k, v); } } }; };
const pakai = (k, cost, force) => k.fetch(new Request('https://do/pakai', { method: 'POST', body: JSON.stringify({ cost, force }) })).then(r => r.json());
const T0 = Date.parse('2026-12-19T03:00:00Z'); // 10:00 WIB

test('batas harian 150', () => assert.equal(BATAS_HARIAN, 150));

test('hariWIB memakai UTC+7', () => {
  assert.equal(hariWIB(Date.parse('2026-12-19T16:59:59Z')), '2026-12-19');
  assert.equal(hariWIB(Date.parse('2026-12-19T17:00:00Z')), '2026-12-20');
});

test('resetWIB adalah tengah malam WIB berikutnya', () => {
  assert.equal(resetWIB(T0), '2026-12-20T00:00:00+07:00');
});

test('150 pemakaian lolos dan yang ke-151 ditolak', async () => {
  const k = new Kuota(gudang(), {}, () => T0);
  for (let i = 0; i < 150; i++) assert.equal((await pakai(k, 1)).ok, true);
  const r = await pakai(k, 1);
  assert.equal(r.ok, false); assert.equal(r.sisa, 0); assert.equal(r.reset, '2026-12-20T00:00:00+07:00');
});

test('biaya 5 saat sisa 3 ditolak tanpa mengurangi sisa', async () => {
  const k = new Kuota(gudang(), {}, () => T0);
  assert.equal((await pakai(k, 147)).sisa, 3);
  const r = await pakai(k, 5);
  assert.equal(r.ok, false); assert.equal(r.sisa, 3);
  assert.equal((await pakai(k, 3)).ok, true);
});

test('force memotong sisa walau tidak cukup, tetapi tidak di bawah nol', async () => {
  const k = new Kuota(gudang(), {}, () => T0);
  await pakai(k, 148);
  const r = await pakai(k, 4, true);
  assert.equal(r.ok, true); assert.equal(r.sisa, 0);
});

test('hari baru mengatur ulang hitungan', async () => {
  let now = T0;
  const k = new Kuota(gudang(), {}, () => now);
  await pakai(k, 150);
  assert.equal((await pakai(k, 1)).ok, false);
  now = Date.parse('2026-12-19T17:00:01Z');
  const r = await pakai(k, 1);
  assert.equal(r.ok, true); assert.equal(r.sisa, 149);
});

test('200 panggilan serempak tidak menembus 150', async () => {
  const k = new Kuota(gudang(), {}, () => T0);
  const hasil = await Promise.all(Array.from({ length: 200 }, () => pakai(k, 1)));
  assert.equal(hasil.filter(h => h.ok).length, 150);
});

test('metode selain POST /pakai ditolak', async () => {
  const k = new Kuota(gudang(), {}, () => T0);
  assert.equal((await k.fetch(new Request('https://do/pakai'))).status, 405);
});
