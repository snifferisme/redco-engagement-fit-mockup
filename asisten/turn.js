import { stripReasoning } from './lib.js';
// Giliran percakapan di sisi browser: baca SSE dari Worker, jalankan tool klien, lanjutkan.
export async function* sseEvents(res) {
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const blok = buf.slice(0, i); buf = buf.slice(i + 2);
      for (const l of blok.split('\n')) if (l.startsWith('data:')) { try { yield JSON.parse(l.slice(5).trim()); } catch { /* abaikan */ } }
    }
  }
}

const MAX_LANJUT = 4;

// post(messages, mode) -> Response; handleClientTool(event) -> Promise<string>; onEvent(event) untuk acara text.
// Hasil: {ok:true, produced} atau {ok:false, error}. Tidak ada produced bila gagal (retry mengulang dari awal).
export async function runTurn({ mode, messages, post, handleClientTool, onEvent, maxLanjut = MAX_LANJUT }) {
  const history = [...messages], semua = [];
  for (let n = 0; n < maxLanjut; n++) {
    let res;
    try { res = await post(history, mode); }
    catch (e) { return { ok: false, error: { code: 'jaringan', message: 'Tidak dapat menghubungi asisten: ' + (e?.message || e) } }; }
    if (!res.ok) {
      const teks = await res.text();
      try { const j = JSON.parse(teks); if (j?.code) return { ok: false, error: { code: j.code, message: j.message || teks, reset: j.reset } }; } catch { /* bukan JSON */ }
      return { ok: false, error: { code: 'http_' + res.status, message: teks.slice(0, 500) } };
    }
    let selesai = null, galat = null; const klien = [];
    try {
      for await (const e of sseEvents(res)) {
        if (e.type === 'text') onEvent(e);
        else if (e.type === 'tool_client') klien.push(e);
        else if (e.type === 'done') selesai = e;
        else if (e.type === 'error') galat = e;
      }
    } catch (e) { return { ok: false, error: { code: 'aliran_putus', message: 'Aliran terputus: ' + (e?.message || e) } }; }
    if (galat) return { ok: false, error: { code: galat.code, message: galat.message } };
    if (!selesai) return { ok: false, error: { code: 'aliran_putus', message: 'Jawaban terputus sebelum selesai.' } };
    const bersih = selesai.produced.map(m => m.role === 'assistant' && typeof m.content === 'string' ? { ...m, content: stripReasoning(m.content) } : m);
    history.push(...bersih); semua.push(...bersih);
    if (!selesai.awaitingClient) return { ok: true, produced: semua };
    for (const e of klien) {
      let isi;
      try { isi = await handleClientTool(e); } catch (x) { isi = 'Galat: ' + (x?.message || x); }
      const pesan = { role: 'tool', tool_call_id: e.id, content: String(isi) };
      history.push(pesan); semua.push(pesan);
    }
  }
  return { ok: false, error: { code: 'putaran_klien_habis', message: 'Terlalu banyak langkah berturut-turut.' } };
}
