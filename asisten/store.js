// Penyimpanan riwayat percakapan di Firestore: asisten/{uid}/percakapan/{id}/pesan/{n}.
// `fs` adalah fungsi modular Firebase Firestore yang disuntikkan (agar dapat diuji dengan tiruan).
const pad = n => String(n).padStart(6, '0');
const bersih = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export function createStore(fs, db, uid) {
  const induk = id => fs.doc(db, 'asisten', uid, 'percakapan', id);
  const koleksiPesan = id => fs.collection(db, 'asisten', uid, 'percakapan', id, 'pesan');
  const hitung = new Map(); // id percakapan -> nomor pesan terakhir

  async function semuaPesan(id) {
    const s = await fs.getDocs(fs.query(koleksiPesan(id), fs.orderBy('n')));
    return s.docs;
  }
  async function terakhir(id) {
    if (!hitung.has(id)) { const d = await semuaPesan(id); hitung.set(id, d.length ? Math.max(...d.map(x => x.data().n)) : 0); }
    return hitung.get(id);
  }

  return {
    async list() {
      const s = await fs.getDocs(fs.query(fs.collection(db, 'asisten', uid, 'percakapan'), fs.orderBy('diubah', 'desc')));
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    async create(judul, mode) {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await fs.setDoc(induk(id), { judul, mode, dibuat: fs.serverTimestamp(), diubah: fs.serverTimestamp() });
      hitung.set(id, 0);
      return id;
    },
    async loadMessages(id) {
      return (await semuaPesan(id)).map(d => { const { n, ...m } = d.data(); return m; });
    },
    async append(id, msg) {
      const n = (await terakhir(id)) + 1;
      await fs.setDoc(fs.doc(db, 'asisten', uid, 'percakapan', id, 'pesan', pad(n)), bersih({ ...msg, n }));
      hitung.set(id, n);
      await fs.setDoc(induk(id), { diubah: fs.serverTimestamp() }, { merge: true });
      return n;
    },
    // Hapus balasan terakhir: semua pesan setelah pesan user terakhir (asisten, tool, jawaban akhir).
    async removeLastAssistant(id) {
      const d = await semuaPesan(id);
      let i = d.length - 1;
      while (i >= 0 && d[i].data().role !== 'user') i--;
      const hapus = d.slice(i + 1);
      for (const x of hapus) await fs.deleteDoc(x.ref);
      hitung.delete(id);
    },
    async remove(id) {
      const d = await semuaPesan(id);
      for (let i = 0; i < d.length; i += 450) {
        const b = fs.writeBatch(db);
        d.slice(i, i + 450).forEach(x => b.delete(x.ref));
        await b.commit();
      }
      await fs.deleteDoc(induk(id));
      hitung.delete(id);
    },
    async rename(id, judul) { await fs.setDoc(induk(id), { judul }, { merge: true }); }
  };
}
