// Perekat /chat: validasi isi, kuota global, aliran SSE ke browser.
import { streamChat as realStream } from './llm.js';

const MAX_BODY = 1_500_000;
const MODES = new Set(['ringkas', 'mendalam']);
const CADANGAN = 'Aplikasi REDCO Engagement Fit mengukur kecocokan rancangan kebijakan SDM ASN dengan kebutuhan pegawai (model REDCO, enam pilar). Halaman: survei, profil, uji, metode, users.';
const KNOWLEDGE_URL = 'https://redco.biz.id/asisten/pengetahuan.md';

let cache = { at: 0, teks: null };
export async function getKnowledge(fetchFn = fetch, nowMs = Date.now()) {
  if (cache.teks && nowMs - cache.at < 600_000) return cache.teks;
  try {
    const r = await fetchFn(KNOWLEDGE_URL);
    if (r.ok) { cache = { at: nowMs, teks: await r.text() }; return cache.teks; }
  } catch { /* pakai cadangan */ }
  return cache.teks || CADANGAN;
}

const json = (obj, status) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
const pakai = (env, body) => env.KUOTA.get(env.KUOTA.idFromName('global')).fetch('https://kuota/pakai', { method: 'POST', body: JSON.stringify(body) }).then(r => r.json());

export function createChat({ streamChat = realStream, getKnowledge: gk = getKnowledge } = {}) {
  return async function chat(request, { who, token, env }) {
    const mentah = await request.text();
    if (mentah.length > MAX_BODY) return json({ code: 'terlalu_besar', message: 'Isi permintaan terlalu besar.' }, 413);
    let body; try { body = JSON.parse(mentah); } catch { return json({ code: 'isi_tidak_sah', message: 'Isi permintaan bukan JSON.' }, 400); }
    if (!MODES.has(body?.mode) || !Array.isArray(body?.messages) || body.messages.length === 0) return json({ code: 'isi_tidak_sah', message: 'mode atau messages tidak sah.' }, 400);

    const k = await pakai(env, { cost: 1 });
    if (!k.ok) return json({ code: 'kuota_habis', message: 'Kuota harian asisten habis.', sisa: k.sisa, reset: k.reset }, 429);

    const knowledge = await gk();
    const enc = new TextEncoder(), kirim = (c, e) => c.enqueue(enc.encode('data: ' + JSON.stringify(e) + '\n\n'));
    const stream = new ReadableStream({
      async start(c) {
        try {
          for await (const e of streamChat({ mode: body.mode, messages: body.messages, knowledge, idToken: token, env })) {
            kirim(c, e);
            if (e.type === 'done' && e.cost > 1) await pakai(env, { cost: e.cost - 1, force: true });
          }
        } catch (e) { kirim(c, { type: 'error', code: 'galat_server', message: String(e?.message || e) }); }
        c.close();
      }
    });
    return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
  };
}
