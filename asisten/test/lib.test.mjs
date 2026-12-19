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
  assert.equal(b[0].type, 'ul'); assert.equal(b[0].items.length, 2); assert.equal(b[1].type, 'ol'); assert.equal(b[1].items[1].inline[0].v, 'y');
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

import { defaultRect, maximizeRect, clampRect, resizeRect } from '../lib.js';
const VP = { w: 1280, h: 800 }, MIN = { w: 340, h: 420 };

test('defaultRect: 400x640 di kanan bawah dengan margin 18, dijepit ke viewport kecil', () => {
  assert.deepEqual(defaultRect(VP), { x: 1280 - 400 - 18, y: 800 - 640 - 18, w: 400, h: 640 });
  const k = defaultRect({ w: 380, h: 500 });
  assert.ok(k.w <= 380 - 24 && k.h <= 500 - 24 && k.x >= 0 && k.y >= 0);
});
test('maximizeRect: memenuhi viewport dengan margin', () => {
  assert.deepEqual(maximizeRect(VP, 12), { x: 12, y: 12, w: 1256, h: 776 });
});
test('clampRect: ukuran dijepit ke min dan viewport, posisi ke dalam layar', () => {
  assert.deepEqual(clampRect({ x: -50, y: -50, w: 100, h: 100 }, VP, MIN), { x: 0, y: 0, w: 340, h: 420 });
  const r = clampRect({ x: 1200, y: 700, w: 5000, h: 5000 }, VP, MIN);
  assert.equal(r.w, 1280); assert.equal(r.h, 800); assert.deepEqual([r.x, r.y], [0, 0]);
});
test('clampRect: viewport lebih kecil dari minimum tidak menghasilkan ukuran negatif', () => {
  const r = clampRect({ x: 0, y: 0, w: 400, h: 400 }, { w: 300, h: 300 }, MIN);
  assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0);
});
test('resizeRect: sisi kanan dan bawah menambah ukuran tanpa menggeser posisi', () => {
  assert.deepEqual(resizeRect({ x: 100, y: 100, w: 400, h: 500 }, 'se', 60, 40, VP, MIN), { x: 100, y: 100, w: 460, h: 540 });
});
test('resizeRect: sisi kiri dan atas menggeser posisi dan menjaga sisi seberang tetap', () => {
  const r = resizeRect({ x: 300, y: 200, w: 400, h: 500 }, 'nw', -50, -30, VP, MIN);
  assert.deepEqual(r, { x: 250, y: 170, w: 450, h: 530 });
  assert.equal(r.x + r.w, 700); assert.equal(r.y + r.h, 700);
});
test('resizeRect: tidak lebih kecil dari minimum, sisi seberang tetap diam', () => {
  const r = resizeRect({ x: 300, y: 200, w: 400, h: 500 }, 'nw', 900, 900, VP, MIN);
  assert.equal(r.w, 340); assert.equal(r.h, 420); assert.equal(r.x + r.w, 700); assert.equal(r.y + r.h, 700);
});
test('resizeRect: tidak keluar viewport', () => {
  const r = resizeRect({ x: 800, y: 100, w: 400, h: 500 }, 'se', 999, 999, VP, MIN);
  assert.ok(r.x + r.w <= 1280 && r.y + r.h <= 800);
  const l = resizeRect({ x: 100, y: 100, w: 400, h: 500 }, 'nw', -999, -999, VP, MIN);
  assert.ok(l.x >= 0 && l.y >= 0);
});
test('resizeRect: sisi tunggal hanya mengubah satu sumbu', () => {
  assert.deepEqual(resizeRect({ x: 100, y: 100, w: 400, h: 500 }, 'e', 50, 999, VP, MIN), { x: 100, y: 100, w: 450, h: 500 });
  assert.deepEqual(resizeRect({ x: 100, y: 100, w: 400, h: 500 }, 'n', 999, -20, VP, MIN), { x: 100, y: 80, w: 400, h: 520 });
});


const inl = t => parseMarkdown(t)[0].inline;
test('md inline: italic dengan * dan _, tebal-italic, coret', () => {
  assert.deepEqual(inl('a *miring* b'), [{ t: 'text', v: 'a ' }, { t: 'i', v: 'miring' }, { t: 'text', v: ' b' }]);
  assert.deepEqual(inl('_miring_'), [{ t: 'i', v: 'miring' }]);
  assert.deepEqual(inl('***keduanya***'), [{ t: 'bi', v: 'keduanya' }]);
  assert.deepEqual(inl('~~salah~~'), [{ t: 's', v: 'salah' }]);
});
test('md inline: snake_case dan perkalian tidak menjadi italic', () => {
  assert.deepEqual(inl('nama_variabel_ini'), [{ t: 'text', v: 'nama_variabel_ini' }]);
  assert.ok(!inl('2 * 3 * 4').some(t => t.t === 'i'));
});
test('md inline: kode dengan backtick ganda memuat backtick tunggal', () => {
  assert.deepEqual(inl('pakai ``a`b`` ya'), [{ t: 'text', v: 'pakai ' }, { t: 'code', v: 'a`b' }, { t: 'text', v: ' ya' }]);
});
test('md inline: tautan https menjadi token ext dengan host', () => {
  assert.deepEqual(inl('[Docs](https://example.com/a?b=1)'), [{ t: 'ext', v: 'Docs', url: 'https://example.com/a?b=1', host: 'example.com' }]);
});
test('md inline: URL telanjang tanpa tanda baca di ujung', () => {
  const t = inl('lihat https://example.com/x, lalu');
  const e = t.find(x => x.t === 'ext');
  assert.equal(e.url, 'https://example.com/x'); assert.equal(e.bare, true);
  assert.equal(t.at(-1).v, ', lalu');
});
test('md inline: javascript:, data:, dan skema lain tidak pernah menjadi tautan', () => {
  for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', '//evil.example']) {
    assert.ok(!inl(`[x](${u})`).some(t => t.t === 'ext' || t.t === 'link'), u);
  }
});
test('md inline: baris baru tunggal dalam paragraf menjadi br', () => {
  assert.deepEqual(inl('a\nb'), [{ t: 'text', v: 'a' }, { t: 'br' }, { t: 'text', v: 'b' }]);
});
test('md blok: tabel dengan header, perataan, dan baris', () => {
  const b = parseMarkdown('| Nama | Nilai |\n|:--|--:|\n| A | 1 |\n| B | 2 |')[0];
  assert.equal(b.type, 'table');
  assert.deepEqual(b.align, ['left', 'right']);
  assert.equal(b.head.length, 2); assert.equal(b.rows.length, 2); assert.equal(b.rows[1][1][0].v, '2');
});
test('md blok: tabel tidak lengkap atau baris kurang kolom tidak melempar galat', () => {
  const b = parseMarkdown('| a | b |\n|---|---|\n| 1 |')[0];
  assert.equal(b.rows[0].length, 2);
  assert.equal(parseMarkdown('| a | b |')[0].type, 'p');
});
test('md blok: kutipan, garis pemisah', () => {
  const q = parseMarkdown('> satu\n> dua')[0];
  assert.equal(q.type, 'quote'); assert.equal(q.blocks[0].type, 'p');
  assert.equal(parseMarkdown('teks\n\n---\n\nlagi')[1].type, 'hr');
  assert.equal(parseMarkdown('* * *')[0].type, 'hr');
});
test('md blok: daftar bersarang dan angka awal', () => {
  const l = parseMarkdown('- a\n  - a1\n  - a2\n- b')[0];
  assert.equal(l.items.length, 2); assert.equal(l.items[0].sub[0].items.length, 2);
  assert.equal(parseMarkdown('3. x\n4. y')[0].start, 3);
  assert.equal(parseMarkdown('1. x')[0].start, undefined);
});
test('md blok: daftar longgar (baris kosong di antara butir) tetap satu daftar', () => {
  const b = parseMarkdown('1. satu\n\n2. dua\n\n3. tiga');
  assert.equal(b.length, 1); assert.equal(b[0].items.length, 3);
});
test('md blok: daftar tugas', () => {
  const l = parseMarkdown('- [x] selesai\n- [ ] belum')[0];
  assert.deepEqual(l.items.map(i => i.checked), [true, false]);
  assert.equal(l.items[0].inline[0].v, 'selesai');
});
test('md blok: pagar ~~~ dan butir dengan baris lanjutan', () => {
  assert.deepEqual(parseMarkdown('~~~js\nx\n~~~')[0], { type: 'code', lang: 'js', text: 'x' });
  const l = parseMarkdown('1. judul\n   rincian')[0];
  assert.ok(l.items[0].inline.some(t => t.t === 'br'));
});
test('md ketahanan: masukan sangat panjang atau patologis selesai cepat dan tidak melempar', () => {
  const t0 = Date.now();
  for (const s of ['*a '.repeat(60000), '[x]('.repeat(30000), '| a '.repeat(40000), '_ '.repeat(80000), '> '.repeat(300) + 'x', '- '.repeat(5000) + 'x'])
    assert.doesNotThrow(() => parseMarkdown(s));
  assert.ok(Date.now() - t0 < 4000, 'terlalu lambat: ' + (Date.now() - t0));
});

import { stripReasoning } from '../lib.js';
test('stripReasoning: membuang blok <think> berpasangan', () => {
  assert.equal(stripReasoning('<think>pikir dulu</think>Halo'), 'Halo');
  assert.equal(stripReasoning('Halo <think>a</think> dunia'), 'Halo  dunia');
});
test('stripReasoning: penutup </think> tanpa pembuka membuang semua teks sebelumnya', () => {
  assert.equal(stripReasoning('The user wants X. Keep it short. </think> Selesai.'), 'Selesai.');
});
test('stripReasoning: pembuka tanpa penutup membuang sampai akhir', () => {
  assert.equal(stripReasoning('Jawaban<think>masih berpikir'), 'Jawaban');
});
test('stripReasoning: tidak mengubah teks biasa dan tidak peka huruf besar', () => {
  assert.equal(stripReasoning('Teks biasa, tanpa tag.'), 'Teks biasa, tanpa tag.');
  assert.equal(stripReasoning('<THINK>x</THINK>Ya'), 'Ya');
  assert.equal(stripReasoning(''), '');
  assert.equal(stripReasoning(null), '');
});

test('trimHistory: membuang pesan asisten kosong tanpa tool_calls, mempertahankan yang bertool_calls', () => {
  const tc = { role: 'assistant', content: null, tool_calls: [{ id: 'c', type: 'function', function: { name: 'x', arguments: '{}' } }] };
  const m = [{ role: 'user', content: 'a' }, { role: 'assistant', content: '' }, { role: 'user', content: 'b' }, tc, { role: 'tool', tool_call_id: 'c', content: 'ok' }, { role: 'assistant', content: null }, { role: 'assistant', content: 'Jawab' }];
  assert.deepEqual(trimHistory(m).map(x => x.role + ':' + (x.content ?? '')), ['user:a', 'user:b', 'assistant:', 'tool:ok', 'assistant:Jawab']);
});
test('trimHistory: membersihkan penalaran yang bocor di riwayat lama dan membuang yang hanya penalaran', () => {
  const m = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'pikir\n</think>\nIsi.' }, { role: 'user', content: 'b' }, { role: 'assistant', content: 'cuma pikir</think>' }];
  assert.deepEqual(trimHistory(m).map(x => x.content), ['a', 'Isi.', 'b']);
});
