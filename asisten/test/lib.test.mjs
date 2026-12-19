import test from 'node:test';
import assert from 'node:assert/strict';
import { trimHistory, validateUpload, prepareAttachment, sanitizeSvg, clampPosition, toMarkdown, isAllowedRoute, ROUTES } from '../lib.js';

const u = c => ({ role: 'user', content: c }), a = c => ({ role: 'assistant', content: c });

test('trimHistory menyisakan 12 terakhir dan selalu diawali pesan user', () => {
  const m = Array.from({ length: 14 }, (_, i) => (i % 2 ? a('a' + i) : u('u' + i)));
  const t = trimHistory(m);
  assert.ok(t.length <= 12); assert.equal(t[0].role, 'user'); assert.equal(t.at(-1).content, 'a13');
});
test('trimHistory tidak menyentuh riwayat pendek dan tidak diawali tool', () => {
  assert.deepEqual(trimHistory([u('x'), a('y')]), [u('x'), a('y')]);
  const m = [u('0'), a('1'), { role: 'tool', tool_call_id: 'c', content: 't' }, u('3')];
  assert.equal(trimHistory(m, 2)[0].role, 'user');
});

test('validateUpload: ekstensi dan ukuran', () => {
  assert.equal(validateUpload('a.pdf', 10).ok, false);
  assert.equal(validateUpload('a.csv', 5 * 1024 * 1024 + 1).ok, false);
  assert.equal(validateUpload('a.csv.exe', 1).ok, false);
  assert.equal(validateUpload('tanpa-ekstensi', 1).ok, false);
  assert.equal(validateUpload('A.MD', 1000).ok, true);
  assert.equal(validateUpload('a.txt', 5 * 1024 * 1024).ok, true);
  assert.match(validateUpload('a.xlsx', 1).reason, /txt|md|csv/i);
});

test('prepareAttachment: teks dipotong ke 200000 karakter dengan penanda', () => {
  const r = prepareAttachment('a.txt', 'x'.repeat(300_000));
  assert.equal(r.truncated, true); assert.ok(r.text.length < 201_000); assert.match(r.note, /dipotong/i);
});
test('prepareAttachment: teks pendek utuh', () => {
  const r = prepareAttachment('a.md', '# Judul\nisi');
  assert.equal(r.truncated, false); assert.match(r.text, /# Judul\nisi/); assert.match(r.text, /a\.md/);
});
test('prepareAttachment: berkas kosong', () => {
  const r = prepareAttachment('a.csv', '');
  assert.match(r.note, /kosong/i); assert.equal(r.truncated, false);
});
test('prepareAttachment: CSV ber-BOM, CRLF, dan sel berkutip bertanda koma terurai benar', () => {
  const csv = '﻿instansi,nilai\r\n"Dinas A, Bagian B",4\r\nDinas C,2\r\n';
  const r = prepareAttachment('d.csv', csv);
  assert.match(r.text, /Kolom: instansi, nilai/); assert.match(r.text, /2 baris data/);
  assert.match(r.text, /Dinas A, Bagian B/); assert.match(r.text, /nilai: min 2, maks 4, rata-rata 3/);
});
test('prepareAttachment: CSV besar hanya memuat 20 baris contoh dan statistik', () => {
  const rows = ['k,v', ...Array.from({ length: 1000 }, (_, i) => `r${i},${i}`)].join('\n');
  const r = prepareAttachment('b.csv', rows);
  assert.match(r.text, /1000 baris data/); assert.match(r.text, /r19\b/); assert.doesNotMatch(r.text, /\br20,/);
  assert.match(r.text, /v: min 0, maks 999/);
});
test('prepareAttachment: CSV hanya header', () => {
  const r = prepareAttachment('h.csv', 'a,b\n');
  assert.match(r.text, /0 baris data/);
});

const OK = '<svg viewBox="0 0 10 10"><rect width="5" height="5"/><text x="1" y="2">Halo</text></svg>';
test('sanitizeSvg menerima SVG sederhana dan menambah xmlns', () => {
  const r = sanitizeSvg(OK);
  assert.equal(r.ok, true); assert.match(r.svg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});
const BURUK = {
  'tanpa viewBox': '<svg><rect/></svg>',
  'bukan svg': '<div>hai</div>',
  'script': '<svg viewBox="0 0 1 1"><script>alert(1)</script></svg>',
  'foreignObject': '<svg viewBox="0 0 1 1"><foreignObject><div/></foreignObject></svg>',
  'onload': '<svg viewBox="0 0 1 1" onload="x()"></svg>',
  'href eksternal': '<svg viewBox="0 0 1 1"><image href="http://jahat.example/a.png"/></svg>',
  'xlink eksternal': '<svg viewBox="0 0 1 1"><image xlink:href="https://jahat.example/a.png"/></svg>',
  'javascript:': '<svg viewBox="0 0 1 1"><a href="javascript:x()"><rect/></a></svg>',
  'url() eksternal': '<svg viewBox="0 0 1 1"><rect style="fill:url(https://jahat.example/f)"/></svg>',
  'terlalu besar': '<svg viewBox="0 0 1 1">' + 'x'.repeat(200 * 1024) + '</svg>'
};
for (const [nama, svg] of Object.entries(BURUK)) test('sanitizeSvg menolak: ' + nama, () => assert.equal(sanitizeSvg(svg).ok, false));
test('sanitizeSvg menolak bukan string', () => assert.equal(sanitizeSvg(null).ok, false));

test('clampPosition menjaga panel di dalam layar', () => {
  assert.deepEqual(clampPosition({ x: -50, y: 900 }, { w: 400, h: 500 }, { w: 1000, h: 800 }), { x: 0, y: 300 });
  assert.deepEqual(clampPosition({ x: 900, y: 10 }, { w: 400, h: 500 }, { w: 1000, h: 800 }), { x: 600, y: 10 });
});
test('clampPosition: layar lebih kecil dari panel ke 0,0', () => {
  assert.deepEqual(clampPosition({ x: 30, y: 30 }, { w: 400, h: 500 }, { w: 300, h: 400 }), { x: 0, y: 0 });
});

test('toMarkdown memuat judul, peran, dan SVG sebagai blok kode', () => {
  const md = toMarkdown({ judul: 'Uji', pesan: [u('buat alur'), { role: 'assistant', content: 'ini', tool_calls: [{ id: '1', type: 'function', function: { name: 'buat_gambar', arguments: JSON.stringify({ judul: 'Alur', svg: OK }) } }] }, { role: 'tool', tool_call_id: '1', content: 'ok' }] });
  assert.match(md, /^# Uji/); assert.match(md, /Peneliti/); assert.match(md, /Asisten/);
  assert.match(md, /```svg\n<svg viewBox/); assert.doesNotMatch(md, /\bok\b.*tool/i);
});

test('isAllowedRoute hanya menerima lima rute', () => {
  for (const r of ROUTES) assert.equal(isAllowedRoute(r), true);
  for (const r of ['', 'http://x', '../x', 'PROFIL', '#profil', 'profil/../users', null, undefined]) assert.equal(isAllowedRoute(r), false);
});

import { parseMarkdown } from '../lib.js';
test('parseMarkdown: tebal dan kode sebaris dalam paragraf', () => {
  assert.deepEqual(parseMarkdown('Ini **tebal** dan `kode`.'), [{ type: 'p', inline: [{ t: 'text', v: 'Ini ' }, { t: 'b', v: 'tebal' }, { t: 'text', v: ' dan ' }, { t: 'code', v: 'kode' }, { t: 'text', v: '.' }] }]);
});
test('parseMarkdown: daftar bernomor dan tak bernomor', () => {
  const b = parseMarkdown('- a\n- b\n\n1. x\n2. y');
  assert.equal(b[0].type, 'ul'); assert.equal(b[0].items.length, 2); assert.equal(b[1].type, 'ol'); assert.equal(b[1].items[1][0].v, 'y');
});
test('parseMarkdown: blok kode berpagar dan judul', () => {
  const b = parseMarkdown('## Judul\n\n```svg\n<svg/>\n```');
  assert.deepEqual(b[0], { type: 'h', level: 2, inline: [{ t: 'text', v: 'Judul' }] });
  assert.deepEqual(b[1], { type: 'code', lang: 'svg', text: '<svg/>' });
});
test('parseMarkdown: HTML tetap teks biasa dan paragraf dipisah baris kosong', () => {
  const b = parseMarkdown('<script>x()</script>\n\nkedua');
  assert.equal(b.length, 2); assert.deepEqual(b[0].inline, [{ t: 'text', v: '<script>x()</script>' }]);
});
test('parseMarkdown: teks kosong atau null menghasilkan daftar kosong; pagar tak tertutup tidak hilang', () => {
  assert.deepEqual(parseMarkdown(''), []); assert.deepEqual(parseMarkdown(null), []);
  assert.equal(parseMarkdown('```\nbelum ditutup')[0].type, 'code');
});

test('parseMarkdown: tautan ke rute yang diizinkan menjadi token link', () => {
  const b = parseMarkdown('Lihat [Profil pegawai](#profil) ya.');
  assert.deepEqual(b[0].inline, [{ t: 'text', v: 'Lihat ' }, { t: 'link', v: 'Profil pegawai', rute: 'profil' }, { t: 'text', v: ' ya.' }]);
});
test('parseMarkdown: tautan berbahaya atau rute tak dikenal tetap teks', () => {
  for (const s of ['[x](https://evil.example)', '[x](javascript:alert(1))', '[x](#bukan-rute)', '[x](/profil)']) {
    assert.ok(!parseMarkdown(s)[0].inline.some(t => t.t === 'link'), s);
  }
});
test('parseMarkdown: tautan berdampingan dengan tebal dan kode tetap benar', () => {
  const t = parseMarkdown('**Penting** di [Uji kebijakan](#uji) `x`')[0].inline;
  assert.deepEqual(t.map(x => x.t), ['b', 'text', 'link', 'text', 'code']);
});
