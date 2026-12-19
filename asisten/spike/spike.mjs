// Uji kecil: apakah token OAuth Claude diterima API untuk Haiku dan Sonnet (streaming),
// dengan dan tanpa tingkat usaha "medium". Galat dicetak apa adanya. Token tidak pernah dicetak.
// Pakai:  CLAUDE_OAUTH_TOKEN=... node asisten/spike/spike.mjs
const TOKEN = process.env.CLAUDE_OAUTH_TOKEN;
if (!TOKEN) { console.error('CLAUDE_OAUTH_TOKEN belum diisi'); process.exit(2); }

const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5'];
const VARIAN = [
  { nama: 'tanpa-usaha', extra: {} },
  { nama: 'usaha-medium', extra: { output_config: { effort: 'medium' } } }
];

async function coba(model, varian) {
  const body = { model, max_tokens: 64, stream: true, messages: [{ role: 'user', content: 'Balas satu kata: siap' }], ...varian.extra };
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': 'oauth-2025-04-20',
      authorization: 'Bearer ' + TOKEN
    },
    body: JSON.stringify(body)
  });
  if (!r.ok) return { ok: false, status: r.status, galat: await r.text() };
  let teks = '', buf = '';
  const dec = new TextDecoder();
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const blok = buf.slice(0, i); buf = buf.slice(i + 2);
      const d = blok.split('\n').find(l => l.startsWith('data: '));
      if (!d) continue;
      try { const j = JSON.parse(d.slice(6)); if (j.type === 'content_block_delta' && j.delta?.text) teks += j.delta.text; } catch {}
    }
  }
  return { ok: true, status: r.status, teks: teks.trim() };
}

let semuaOk = true;
for (const m of MODELS) for (const v of VARIAN) {
  try {
    const h = await coba(m, v);
    if (h.ok) console.log(`OK model=${m} usaha=${v.nama} status=${h.status} jawaban="${h.teks}"`);
    else { semuaOk = false; console.log(`GALAT model=${m} usaha=${v.nama} status=${h.status}\n${h.galat}`); }
  } catch (e) { semuaOk = false; console.log(`GALAT model=${m} usaha=${v.nama} jaringan: ${e.message}`); }
}
process.exit(semuaOk ? 0 : 1);
