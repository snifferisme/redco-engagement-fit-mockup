// Penghitung kuota harian global (Durable Object). Hari dihitung menurut WIB (UTC+7).
export const BATAS_HARIAN = 150;
const WIB_MS = 7 * 3600_000;

export function hariWIB(nowMs) { return new Date(nowMs + WIB_MS).toISOString().slice(0, 10); }
export function resetWIB(nowMs) {
  const besok = new Date(Date.parse(hariWIB(nowMs) + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
  return besok + 'T00:00:00+07:00';
}

export class Kuota {
  constructor(state, env, now = Date.now) { this.state = state; this.now = now; this.antre = Promise.resolve(); }

  // Semua pemakaian diserialkan di sini agar benar walau penyimpanan bersifat asinkron.
  serial(fn) { const p = this.antre.then(fn, fn); this.antre = p.catch(() => {}); return p; }

  async pakai(cost, force) {
    const t = this.now(), hari = hariWIB(t);
    let simpan = await this.state.storage.get('kuota');
    if (!simpan || simpan.hari !== hari) simpan = { hari, terpakai: 0 };
    const sisaAwal = BATAS_HARIAN - simpan.terpakai;
    if (cost > sisaAwal && !force) return { ok: false, sisa: Math.max(0, sisaAwal), reset: resetWIB(t) };
    simpan.terpakai = Math.min(BATAS_HARIAN, simpan.terpakai + cost);
    await this.state.storage.put('kuota', simpan);
    return { ok: true, sisa: BATAS_HARIAN - simpan.terpakai, reset: resetWIB(t) };
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/pakai') return new Response('metode tidak didukung', { status: 405 });
    const { cost, force } = await request.json();
    const c = Number(cost);
    if (!Number.isFinite(c) || c < 0) return new Response('biaya tidak valid', { status: 400 });
    const hasil = await this.serial(() => this.pakai(c, !!force));
    return new Response(JSON.stringify(hasil), { headers: { 'content-type': 'application/json' } });
  }
}
