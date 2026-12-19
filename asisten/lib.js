// Fungsi murni panel asisten (tanpa DOM, agar dapat diuji di Node dan dipakai di browser).
export const ROUTES = ['survei', 'profil', 'uji', 'metode', 'users'];
export const MAX_UPLOAD = 5 * 1024 * 1024;
export const MAX_ATTACH_CHARS = 200_000;
export const MAX_SVG = 200 * 1024;

export function isAllowedRoute(r) { return typeof r === 'string' && ROUTES.includes(r); }

export function trimHistory(messages, max = 12) {
  let t = messages.slice(-max);
  while (t.length && t[0].role !== 'user') t = t.slice(1);
  return t;
}

export function validateUpload(name, size) {
  const m = /\.([A-Za-z0-9]+)$/.exec(name || '');
  const ext = m ? m[1].toLowerCase() : '';
  if (!['txt', 'md', 'csv'].includes(ext)) return { ok: false, reason: 'Hanya berkas .txt, .md, atau .csv yang boleh diunggah.' };
  if (size > MAX_UPLOAD) return { ok: false, reason: 'Ukuran berkas maksimal 5 MB.' };
  return { ok: true };
}

function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}

const fmt = n => (Math.round(n * 100) / 100).toString();

export function prepareAttachment(name, text) {
  const isi = (text || '').replace(/^﻿/, '');
  if (!isi.trim()) return { text: '', truncated: false, note: 'Berkas kosong.' };
  if (/\.csv$/i.test(name)) {
    const rows = parseCsv(isi), head = rows[0] || [], data = rows.slice(1);
    const baris = [`[Lampiran: ${name} — CSV, ${data.length} baris data, ${head.length} kolom]`, 'Kolom: ' + head.join(', '), `Contoh ${Math.min(20, data.length)} baris pertama:`, ...data.slice(0, 20).map(r => r.join(' | '))];
    const stat = [];
    head.forEach((h, c) => {
      const v = data.map(r => r[c]).filter(x => x !== undefined && x !== '');
      const n = v.map(Number).filter(Number.isFinite);
      if (v.length && n.length / v.length >= 0.8) stat.push(`- ${h}: min ${fmt(Math.min(...n))}, maks ${fmt(Math.max(...n))}, rata-rata ${fmt(n.reduce((s, x) => s + x, 0) / n.length)} (${n.length} terisi)`);
    });
    if (stat.length) baris.push('Statistik kolom numerik:', ...stat);
    return { text: baris.join('\n'), truncated: false, note: '' };
  }
  const potong = isi.length > MAX_ATTACH_CHARS;
  return { text: `[Lampiran: ${name}]\n` + (potong ? isi.slice(0, MAX_ATTACH_CHARS) : isi), truncated: potong, note: potong ? `Berkas dipotong ke ${MAX_ATTACH_CHARS} karakter dari ${isi.length}.` : '' };
}

export function sanitizeSvg(svg) {
  const no = reason => ({ ok: false, reason });
  if (typeof svg !== 'string') return no('SVG bukan teks.');
  let s = svg.trim().replace(/^<\?xml[^>]*\?>\s*/i, '');
  if (s.length > MAX_SVG) return no('SVG lebih dari 200 KB.');
  const root = /^<svg\b[^>]*>/i.exec(s);
  if (!root) return no('Bukan elemen svg.');
  if (!/\sviewBox\s*=/i.test(root[0])) return no('SVG wajib punya viewBox.');
  const larangan = [
    [/<\s*script/i, 'script'], [/foreignObject/i, 'foreignObject'], [/<\s*(iframe|object|embed|link|meta)\b/i, 'elemen terlarang'],
    [/\son[a-z]+\s*=/i, 'atribut on*'], [/javascript:/i, 'javascript:'],
    [/(xlink:)?href\s*=\s*["']?\s*(https?:|\/\/|data:)/i, 'rujukan eksternal'], [/url\(\s*["']?\s*(https?:|\/\/)/i, 'url() eksternal'], [/@import/i, '@import']
  ];
  for (const [re, nama] of larangan) if (re.test(s)) return no('SVG memuat ' + nama + '.');
  if (!/\sxmlns\s*=/i.test(root[0])) s = s.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return { ok: true, svg: s };
}

export function clampPosition(pos, size, vp) {
  return { x: Math.max(0, Math.min(pos.x, vp.w - size.w)), y: Math.max(0, Math.min(pos.y, vp.h - size.h)) };
}

export function toMarkdown(thread) {
  const out = [`# ${thread.judul || 'Percakapan'}`, ''];
  for (const m of thread.pesan) {
    if (m.role === 'tool') continue;
    out.push(m.role === 'user' ? '## Peneliti' : '## Asisten', '');
    if (m.content) out.push(String(m.content), '');
    for (const tc of m.tool_calls || []) {
      if (tc.function?.name !== 'buat_gambar') continue;
      try { const a = JSON.parse(tc.function.arguments); out.push(`### Gambar: ${a.judul || ''}`, '', '```svg', a.svg, '```', ''); } catch { /* lewati */ }
    }
  }
  return out.join('\n');
}

// Markdown sederhana menjadi blok data; peramban membangun node DOM darinya (tanpa innerHTML).
function inline(s) {
  const out = []; const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(#([a-z]+)\)/g; let i = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > i) out.push({ t: 'text', v: s.slice(i, m.index) });
    if (m[1] !== undefined) out.push({ t: 'b', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'code', v: m[2] });
    else if (isAllowedRoute(m[4])) out.push({ t: 'link', v: m[3], rute: m[4] });
    else out.push({ t: 'text', v: m[0] });
    i = m.index + m[0].length;
  }
  if (i < s.length) out.push({ t: 'text', v: s.slice(i) });
  return out;
}
export function parseMarkdown(text) {
  if (!text) return [];
  const lines = String(text).replace(/\r\n/g, '\n').split('\n'), blocks = [];
  let para = [];
  const flush = () => { if (para.length) { blocks.push({ type: 'p', inline: inline(para.join(' ')) }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const f = /^```\s*([A-Za-z0-9_-]*)\s*$/.exec(l);
    if (f) { flush(); const buf = []; i++; while (i < lines.length && !/^```\s*$/.test(lines[i])) buf.push(lines[i++]); blocks.push({ type: 'code', lang: f[1], text: buf.join('\n') }); continue; }
    if (!l.trim()) { flush(); continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) { flush(); blocks.push({ type: 'h', level: h[1].length, inline: inline(h[2]) }); continue; }
    const ul = /^\s*[-*]\s+(.*)$/.exec(l), ol = /^\s*\d+[.)]\s+(.*)$/.exec(l);
    if (ul || ol) {
      flush(); const tipe = ul ? 'ul' : 'ol', items = [];
      for (; i < lines.length; i++) { const x = (ul ? /^\s*[-*]\s+(.*)$/ : /^\s*\d+[.)]\s+(.*)$/).exec(lines[i]); if (!x) { i--; break; } items.push(inline(x[1])); }
      blocks.push({ type: tipe, items }); continue;
    }
    para.push(l.trim());
  }
  flush();
  return blocks;
}
