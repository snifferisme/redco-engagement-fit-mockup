import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../store.js';

// Firestore tiruan di memori dengan bentuk fungsi modular SDK (path berupa string bergaris miring).
function fakeFs() {
  const docs = new Map(); let batches = [];
  const p = (...s) => s.join('/');
  const fs = {
    collection: (db, ...s) => ({ path: p(...s) }),
    doc: (db, ...s) => ({ path: p(...s), id: s[s.length - 1] }),
    serverTimestamp: () => 'TS',
    setDoc: async (ref, data) => { docs.set(ref.path, { ...(docs.get(ref.path) || {}), ...data }); },
    deleteDoc: async ref => { docs.delete(ref.path); },
    getDocs: async q => { const pre = q.path + '/'; const out = [...docs].filter(([k]) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(([k, v]) => ({ id: k.slice(pre.length), data: () => v, ref: { path: k } })); out.sort((a, b) => (q.desc ? -1 : 1) * a.id.localeCompare(b.id)); return { docs: out }; },
    query: (c, ...o) => ({ ...c, desc: o.some(x => x?.desc) }),
    orderBy: (f, dir) => ({ desc: dir === 'desc', f }),
    writeBatch: () => { const ops = []; const b = { delete: r => ops.push(r.path), commit: async () => { batches.push(ops.length); ops.forEach(k => docs.delete(k)); } }; return b; }
  };
  return { fs, docs, batches: () => batches };
}
const mk = () => { const f = fakeFs(); return { ...f, store: createStore(f.fs, {}, 'uid1') }; };

test('create lalu append dua pesan: urutan benar', async () => {
  const { store } = mk();
  const id = await store.create('Judul', 'ringkas');
  await store.append(id, { role: 'user', content: 'a' }); await store.append(id, { role: 'assistant', content: 'b' });
  assert.deepEqual((await store.loadMessages(id)).map(m => m.content), ['a', 'b']);
});
test('append mengembalikan nomor dan memakai jalur asisten/{uid}/percakapan/{id}/pesan/{n}', async () => {
  const { store, docs } = mk(); const id = await store.create('J', 'ringkas');
  assert.equal(await store.append(id, { role: 'user', content: 'x' }), 1);
  assert.ok(docs.has(`asisten/uid1/percakapan/${id}/pesan/000001`));
});
test('remove menghapus semua pesan (lebih dari 450, dalam beberapa batch) lalu dokumen induk', async () => {
  const { store, docs, batches } = mk(); const id = await store.create('J', 'ringkas');
  for (let i = 0; i < 460; i++) await store.append(id, { role: 'user', content: String(i) });
  await store.remove(id);
  assert.equal([...docs.keys()].filter(k => k.includes(id)).length, 0);
  assert.ok(batches().length >= 2); assert.ok(batches().every(n => n <= 450));
});
test('removeLastAssistant hanya menghapus pesan asisten terakhir', async () => {
  const { store } = mk(); const id = await store.create('J', 'ringkas');
  await store.append(id, { role: 'user', content: 'q' }); await store.append(id, { role: 'assistant', content: 'a1' }); await store.append(id, { role: 'user', content: 'q2' }); await store.append(id, { role: 'assistant', content: 'a2' });
  await store.removeLastAssistant(id);
  assert.deepEqual((await store.loadMessages(id)).map(m => m.content), ['q', 'a1', 'q2']);
});
test('removeLastAssistant juga menghapus pesan tool yang menyertainya, bukan pesan user', async () => {
  const { store } = mk(); const id = await store.create('J', 'ringkas');
  await store.append(id, { role: 'user', content: 'q' });
  await store.append(id, { role: 'assistant', content: null, tool_calls: [{ id: 'c' }] }); await store.append(id, { role: 'tool', tool_call_id: 'c', content: 'r' }); await store.append(id, { role: 'assistant', content: 'jawab' });
  await store.removeLastAssistant(id);
  assert.deepEqual((await store.loadMessages(id)).map(m => m.role), ['user']);
});
test('list mengurutkan terbaru dahulu dan rename mengubah judul', async () => {
  const { store } = mk(); const a = await store.create('Pertama', 'ringkas'); const b = await store.create('Kedua', 'mendalam');
  await store.rename(a, 'Diganti');
  const l = await store.list();
  assert.deepEqual(l.map(x => x.judul).sort(), ['Diganti', 'Kedua']); assert.equal(l.length, 2);
});
