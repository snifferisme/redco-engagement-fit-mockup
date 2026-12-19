// Fungsi murni panel asisten (tanpa DOM, agar dapat diuji di Node dan dipakai di browser).
export const ROUTES = ['survei', 'profil', 'uji', 'metode', 'users'];
export const MAX_UPLOAD = 5 * 1024 * 1024;
export const MAX_ATTACH_CHARS = 200_000;
export const MAX_SVG = 200 * 1024;

export function isAllowedRoute(r) { return typeof r === 'string' && ROUTES.includes(r); }

// Pesan asisten tanpa teks dan tanpa tool_calls (balasan kosong) dibuang, dan penalaran yang bocor
// di riwayat lama dibersihkan, supaya percakapan yang sudah tercemar pulih.
export function trimHistory(messages, max = 12) {
  const bersih = [];
  for (const m of messages) {
    if (m.role === 'assistant' && typeof m.content === 'string') {
      const isi = stripReasoning(m.content);
      if (!isi && !m.tool_calls?.length) continue;
      bersih.push(isi === m.content ? m : { ...m, content: isi });
    } else if (m.role === 'assistant' && m.content == null && !m.tool_calls?.length) continue;
    else bersih.push(m);
  }
  let t = bersih.slice(-max);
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

// Markdown menjadi blok data; peramban membangun node DOM darinya (tanpa innerHTML).
// Semua regex dibatasi panjangnya agar masukan patologis tidak membuatnya macet.
const INLINE_RE = new RegExp([
  '``((?:(?!``).){1,2000}?)``',                         // 1 kode (backtick ganda)
  '`([^`\\n]{1,2000})`',                            // 2 kode
  '\\[([^\\]\\n]{1,300})\\]\\(([^)\\s]{1,2000})\\)', // 3,4 tautan
  '\\*\\*\\*([^*\\n]{1,1000})\\*\\*\\*',            // 5 tebal-miring
  '\\*\\*([^*\\n]{1,1000})\\*\\*',                  // 6 tebal
  '~~([^~\\n]{1,1000})~~',                          // 7 coret
  '\\*(?![\\s*])([^*\\n]{1,500}?)(?<![\\s*])\\*',   // 8 miring *
  '(?<![\\w_])_(?![\\s_])([^_\\n]{1,500}?)(?<![\\s_])_(?![\\w_])', // 9 miring _
  '(https?:\\/\\/[^\\s<>()\\[\\]]{1,2000}[^\\s<>()\\[\\].,;:!?\'"])' // 10 URL telanjang
].join('|'), 'g');

function tautan(label, url) {
  if (url.startsWith('#')) return isAllowedRoute(url.slice(1)) ? { t: 'link', v: label, rute: url.slice(1) } : null;
  if (!/^https?:\/\//i.test(url)) return null;
  try { const u = new URL(url); if (u.protocol !== 'http:' && u.protocol !== 'https:') return null; return { t: 'ext', v: label, url: u.href, host: u.hostname }; }
  catch { return null; }
}
function pecahBaris(tok) {
  if (tok.t !== 'text' || !tok.v.includes('\n')) return [tok];
  const out = [];
  tok.v.split('\n').forEach((x, k) => { if (k) out.push({ t: 'br' }); if (x) out.push({ t: 'text', v: x }); });
  return out;
}
function inline(s) {
  const out = []; let i = 0, m;
  INLINE_RE.lastIndex = 0;
  while ((m = INLINE_RE.exec(s))) {
    if (m.index > i) out.push({ t: 'text', v: s.slice(i, m.index) });
    let tok;
    if (m[1] !== undefined) tok = { t: 'code', v: m[1].trim() };
    else if (m[2] !== undefined) tok = { t: 'code', v: m[2] };
    else if (m[3] !== undefined) tok = tautan(m[3], m[4]) || { t: 'text', v: m[0] };
    else if (m[5] !== undefined) tok = { t: 'bi', v: m[5] };
    else if (m[6] !== undefined) tok = { t: 'b', v: m[6] };
    else if (m[7] !== undefined) tok = { t: 's', v: m[7] };
    else if (m[8] !== undefined) tok = { t: 'i', v: m[8] };
    else if (m[9] !== undefined) tok = { t: 'i', v: m[9] };
    else { const t = tautan(m[10], m[10]); tok = t ? { ...t, bare: true } : { t: 'text', v: m[0] }; }
    out.push(tok);
    i = m.index + m[0].length;
  }
  if (i < s.length) out.push({ t: 'text', v: s.slice(i) });
  return out.flatMap(pecahBaris);
}

const LI = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const FENCE = /^\s*(```|~~~)\s*([A-Za-z0-9_+-]*)\s*$/;
const TSEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const indentOf = x => x.replace(/\t/g, '    ').length;

function sel(row) {
  let r = row.trim(); if (r.startsWith('|')) r = r.slice(1); if (r.endsWith('|') && !r.endsWith('\\|')) r = r.slice(0, -1);
  return r.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
}

function bacaDaftar(lines, i, indent) {
  const first = LI.exec(lines[i]), ordered = /\d/.test(first[2]);
  const list = { type: ordered ? 'ol' : 'ul', items: [] };
  const awal = ordered ? parseInt(first[2], 10) : 1;
  if (ordered && awal !== 1) list.start = awal;
  while (i < lines.length) {
    let l = lines[i];
    if (!l.trim()) { // butir longgar: lanjut bila baris tak kosong berikutnya masih butir sejajar atau lebih dalam
      let k = i; while (k < lines.length && !lines[k].trim()) k++;
      const nx = k < lines.length ? LI.exec(lines[k]) : null;
      if (nx && indentOf(nx[1]) >= indent) { i = k; l = lines[i]; } else break;
    }
    const m = LI.exec(l);
    if (!m) {
      const ind = indentOf(l.match(/^\s*/)[0]);
      if (list.items.length && ind > indent) { list.items.at(-1).raw += '\n' + l.trim(); i++; continue; }
      break;
    }
    const ind = indentOf(m[1]);
    if (ind < indent) break;
    if (ind > indent) { const [sub, ni] = bacaDaftar(lines, i, ind); list.items.at(-1).sub.push(sub); i = ni; continue; }
    if (/\d/.test(m[2]) !== ordered) break;
    let teks = m[3], checked = null; const t = /^\[( |x|X)\]\s+(.*)$/.exec(teks);
    if (t) { checked = t[1] !== ' '; teks = t[2]; }
    list.items.push({ raw: teks, sub: [], checked }); i++;
  }
  for (const it of list.items) { it.inline = inline(it.raw); delete it.raw; }
  return [list, i];
}

export function parseMarkdown(text, depth = 0) {
  if (!text) return [];
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n'), blocks = [];
  let para = [];
  const flush = () => { if (para.length) { blocks.push({ type: 'p', inline: inline(para.join('\n')) }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const f = FENCE.exec(l);
    if (f) {
      flush(); const buf = []; i++;
      while (i < lines.length && !new RegExp('^\\s*' + f[1] + '\\s*$').test(lines[i])) buf.push(lines[i++]);
      blocks.push({ type: 'code', lang: f[2], text: buf.join('\n') }); continue;
    }
    if (!l.trim()) { flush(); continue; }
    if (HR.test(l)) { flush(); blocks.push({ type: 'hr' }); continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) { flush(); blocks.push({ type: 'h', level: h[1].length, inline: inline(h[2]) }); continue; }
    if (/^\s{0,3}>/.test(l) && depth < 4) {
      flush(); const buf = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) buf.push(lines[i++].replace(/^\s{0,3}>\s?/, ''));
      i--; blocks.push({ type: 'quote', blocks: parseMarkdown(buf.join('\n'), depth + 1) }); continue;
    }
    if (l.includes('|') && i + 1 < lines.length && TSEP.test(lines[i + 1]) && sel(l).length > 1 && sel(lines[i + 1]).length === sel(l).length) {
      flush(); const head = sel(l), align = sel(lines[i + 1]).map(c => c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null);
      const rows = []; i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) { const c = sel(lines[i]); rows.push(head.map((_, k) => inline(c[k] ?? ''))); i++; }
      i--; blocks.push({ type: 'table', align: head.map((_, k) => align[k] ?? null), head: head.map(inline), rows }); continue;
    }
    if (LI.test(l)) {
      flush(); const [list, ni] = bacaDaftar(lines, i, indentOf(LI.exec(l)[1]));
      blocks.push(list); i = ni - 1; continue;
    }
    para.push(l.trim());
  }
  flush();
  return blocks;
}

// Geometri jendela panel (murni). rect = {x, y, w, h}; vp = {w, h}; min = {w, h}.
export function defaultRect(vp) {
  const w = Math.min(400, Math.max(1, vp.w - 24)), h = Math.min(640, Math.max(1, vp.h - 24));
  return { x: Math.max(0, vp.w - w - 18), y: Math.max(0, vp.h - h - 18), w, h };
}
export function maximizeRect(vp, margin = 12) {
  return { x: margin, y: margin, w: Math.max(1, vp.w - 2 * margin), h: Math.max(1, vp.h - 2 * margin) };
}
export function clampRect(rect, vp, min) {
  const w = Math.min(vp.w, Math.max(min.w, rect.w)), h = Math.min(vp.h, Math.max(min.h, rect.h));
  return { x: Math.max(0, Math.min(rect.x, vp.w - w)), y: Math.max(0, Math.min(rect.y, vp.h - h)), w, h };
}
export function resizeRect(rect, handle, dx, dy, vp, min) {
  let { x, y, w, h } = rect;
  const right = x + w, bottom = y + h;
  if (handle.includes('e')) w = Math.min(vp.w - x, Math.max(min.w, w + dx));
  if (handle.includes('s')) h = Math.min(vp.h - y, Math.max(min.h, h + dy));
  if (handle.includes('w')) { x = Math.max(0, Math.min(x + dx, right - min.w)); w = right - x; }
  if (handle.includes('n')) { y = Math.max(0, Math.min(y + dy, bottom - min.h)); h = bottom - y; }
  return { x, y, w, h };
}

// Model kadang menulis penalarannya ke isi jawaban (tanpa pembuka, hanya penutup </think>).
// Yang tampil hanya teks setelah penutup terakhir; blok <think> berpasangan dan pembuka yang tak tertutup dibuang.
export function stripReasoning(s) {
  let t = String(s ?? '');
  t = t.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const i = t.toLowerCase().lastIndexOf('</think>');
  if (i >= 0) t = t.slice(i + '</think>'.length);
  t = t.replace(/<think>[\s\S]*$/i, '');
  return t.trim();
}
