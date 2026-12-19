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
const MAX_KOSONG = 2; // ulangan diam-diam bila model membalas tanpa teks

// post(messages, mode) -> Response; handleClientTool(event) -> Promise<string>; onEvent(event) untuk acara text
// (dan {type:'reset'} sebelum ulangan balasan kosong, agar teks sebagian dibuang).
// Hasil: {ok:true, produced, kosong?} atau {ok:false, error, produced?}. produced pada kegagalan hanya ada bila
// sudah ada pesan sah (mis. hasil tool klien yang sudah dijalankan) supaya tidak hilang dan tidak diulang.
export async function runTurn({ mode, messages, post, handleClientTool, onEvent, maxLanjut = MAX_LANJUT }) {
  const history = [...messages], semua = [];
  const gagal = error => (semua.length ? { ok: false, error, produced: [...semua] } : { ok: false, error });
  let kosongKali = 0;
  for (let n = 0; n < maxLanjut; n++) {
    let res;
    try { res = await post(history, mode); }
    catch (e) { return gagal({ code: 'jaringan', message: 'Tidak dapat menghubungi asisten: ' + (e?.message || e) }); }
    if (!res.ok) {
      const teks = await res.text();
      try { const j = JSON.parse(teks); if (j?.code) return gagal({ code: j.code, message: j.message || teks, reset: j.reset }); } catch { /* bukan JSON */ }
      return gagal({ code: 'http_' + res.status, message: teks.slice(0, 500) });
    }
    let selesai = null, galat = null; const klien = [];
    try {
      for await (const e of sseEvents(res)) {
        if (e.type === 'text' || e.type === 'reset') onEvent(e);
        else if (e.type === 'tool_client') klien.push(e);
        else if (e.type === 'done') selesai = e;
        else if (e.type === 'error') galat = e;
      }
    } catch (e) { return gagal({ code: 'aliran_putus', message: 'Aliran terputus: ' + (e?.message || e) }); }
    if (galat) return gagal({ code: galat.code, message: galat.message });
    if (!selesai) return gagal({ code: 'aliran_putus', message: 'Jawaban terputus sebelum selesai.' });
    const bersih = selesai.produced.map(m => m.role === 'assistant' && typeof m.content === 'string' ? { ...m, content: stripReasoning(m.content) } : m);
    const akhir = bersih.at(-1);
    // Balasan akhir tanpa teks terlihat dan tanpa tool: jangan disimpan (mencemari riwayat), ulangi.
    const kosong = !selesai.awaitingClient && (!akhir || (akhir.role === 'assistant' && !akhir.tool_calls?.length && !akhir.content));
    const sah = kosong ? bersih.slice(0, -1) : bersih;
    history.push(...sah); semua.push(...sah);
    if (kosong) {
      if (kosongKali >= MAX_KOSONG) return { ok: true, produced: semua, kosong: true };
      kosongKali++; n--; onEvent({ type: 'reset' }); continue;
    }
    if (!selesai.awaitingClient) return { ok: true, produced: semua };
    for (const e of klien) {
      let isi;
      try { isi = await handleClientTool(e); } catch (x) { isi = 'Galat: ' + (x?.message || x); }
      const pesan = { role: 'tool', tool_call_id: e.id, content: String(isi) };
      history.push(pesan); semua.push(pesan);
    }
  }
  return gagal({ code: 'putaran_klien_habis', message: 'Terlalu banyak langkah berturut-turut.' });
}
