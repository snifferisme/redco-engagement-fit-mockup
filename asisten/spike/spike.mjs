// Uji kecil penyedia LLM kompatibel OpenAI: streaming biasa, lalu streaming dengan tool.
// Galat dicetak apa adanya. Kunci tidak pernah dicetak.
// Pakai:  LLM_API_KEY=... LLM_BASE_URL=https://.../v1 LLM_MODEL=... node asisten/spike/spike.mjs
const KEY = process.env.LLM_API_KEY, BASE = (process.env.LLM_BASE_URL || '').replace(/\/$/, ''), MODEL = process.env.LLM_MODEL;
if (!KEY || !BASE || !MODEL) { console.error('LLM_API_KEY, LLM_BASE_URL, LLM_MODEL wajib diisi'); process.exit(2); }

async function panggil(nama, body) {
  const r = await fetch(BASE + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: MODEL, stream: true, ...body })
  });
  if (!r.ok) { console.log(`GALAT ${nama} status=${r.status}\n${await r.text()}`); return false; }
  let teks = '', alat = {}, buf = '', selesai = null;
  const dec = new TextDecoder();
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const blok = buf.slice(0, i); buf = buf.slice(i + 2);
      for (const l of blok.split('\n')) {
        if (!l.startsWith('data:')) continue;
        const d = l.slice(5).trim();
        if (d === '[DONE]') continue;
        try {
          const j = JSON.parse(d), c = j.choices?.[0];
          if (c?.delta?.content) teks += c.delta.content;
          for (const t of c?.delta?.tool_calls || []) {
            const a = (alat[t.index ?? 0] ||= { nama: '', args: '' });
            if (t.function?.name) a.nama += t.function.name;
            if (t.function?.arguments) a.args += t.function.arguments;
          }
          if (c?.finish_reason) selesai = c.finish_reason;
        } catch {}
      }
    }
  }
  console.log(`OK ${nama} finish=${selesai} jawaban="${teks.trim().slice(0, 80)}" alat=${JSON.stringify(Object.values(alat))}`);
  return { teks, alat: Object.values(alat), selesai };
}

let ok = true;
const a = await panggil('streaming-biasa', { max_tokens: 64, messages: [{ role: 'user', content: 'Balas satu kata: siap' }] });
ok = ok && !!a;
const b = await panggil('streaming-tool', {
  max_tokens: 256,
  messages: [{ role: 'user', content: 'Buka halaman profil.' }],
  tools: [{ type: 'function', function: { name: 'navigasi', description: 'Buka halaman aplikasi.', parameters: { type: 'object', properties: { rute: { type: 'string', enum: ['survei', 'profil', 'uji', 'metode', 'users'] } }, required: ['rute'] } } }],
  tool_choice: 'auto'
});
ok = ok && !!b && b.alat.length > 0 && b.alat[0].nama === 'navigasi';
if (b && !(b.alat.length > 0)) console.log('CATATAN: model tidak memanggil tool pada uji ini');
process.exit(ok ? 0 : 1);
