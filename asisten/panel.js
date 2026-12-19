// Panel asisten AI (hanya Owner/Admin). Dimuat sebagai ES module oleh index.html bila peran sesuai.
import { trimHistory, validateUpload, prepareAttachment, sanitizeSvg, clampPosition, toMarkdown, isAllowedRoute, parseMarkdown } from './lib.js';
import { createStore } from './store.js';
import { runTurn } from './turn.js';
import { validateAction, describeAction } from './actions.js';

const ICON = {
  spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20.5 10l-6.3 1.7L12 18l-2.2-6.3L3.5 10l6.3-1.7z"/><path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z" opacity=".7"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg>',
  min: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 12h12"/></svg>',
  big: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.5l-8.6 8.6a5 5 0 01-7-7l9-9a3.3 3.3 0 014.7 4.7l-9 9a1.7 1.7 0 01-2.4-2.4l8.3-8.3"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 20l18-8L3 4v6l11 2-11 2z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
};

const CSS = `
#askBtn{position:fixed;right:18px;bottom:18px;z-index:55;display:flex;align-items:center;gap:8px;height:48px;padding:0 18px 0 14px;border:0;border-radius:24px;background:#25317A;color:#fff;font:600 14px var(--body,system-ui);box-shadow:0 8px 24px rgba(21,28,64,.35);cursor:pointer}
#askBtn svg{width:20px;height:20px;color:#F6B04A}
#askBtn:hover{background:#34439C}
#askPanel{position:fixed;z-index:60;display:flex;flex-direction:column;width:min(400px,calc(100vw - 24px));height:min(640px,calc(100vh - 24px));background:var(--card,#fff);color:var(--ink,#151C40);border:1px solid var(--line,#E3E8F4);border-radius:16px;box-shadow:0 18px 48px rgba(21,28,64,.32);overflow:hidden;font-size:14px}
#askPanel[hidden],#askBtn[hidden]{display:none}
#askPanel.big{width:min(760px,calc(100vw - 24px));height:min(860px,calc(100vh - 24px))}
#askPanel.mini{height:auto}
#askPanel.mini .ask-body{display:none}
.ask-head{display:flex;align-items:center;gap:2px;padding:10px 8px 10px 14px;background:#0F1430;color:#fff;cursor:grab;touch-action:none;user-select:none}
.ask-head.drag{cursor:grabbing}
.ask-title{flex:1;min-width:0;font:700 14px var(--disp,system-ui);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ask-head button{width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:8px;background:transparent;color:#fff;cursor:pointer}
.ask-head button:hover{background:rgba(255,255,255,.14)}
.ask-head button:disabled{opacity:.35;cursor:default}
.ask-head svg{width:17px;height:17px}
.ask-body{flex:1;min-height:0;display:flex;flex-direction:column}
.ask-msgs{flex:1;min-height:0;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px}
.ask-u{align-self:flex-end;max-width:85%;background:var(--pan2,#EAEEFB);padding:9px 12px;border-radius:14px 14px 4px 14px;white-space:pre-wrap;overflow-wrap:anywhere}
.ask-a{align-self:stretch;overflow-wrap:anywhere;line-height:1.5}
.ask-a p{margin:0 0 8px}.ask-a ul,.ask-a ol{margin:0 0 8px;padding-left:20px}.ask-a h3,.ask-a h4,.ask-a h5{margin:6px 0}
.ask-ref{display:inline-flex;align-items:center;margin:0 2px;padding:0 8px;height:22px;border:1px solid #25317A;border-radius:6px;background:var(--card,#fff);color:#25317A;font:600 12px var(--body,system-ui);cursor:pointer;vertical-align:1px}
.ask-ref:hover{background:#25317A;color:#fff}
.ask-ref:focus-visible{outline:2px solid #F6B04A;outline-offset:2px}
.ask-card{align-self:stretch;border:1px solid #F2C14E;background:var(--note,#FBF3DE);color:var(--notei,#5E4E1F);border-radius:12px;padding:10px 12px;font-size:13px}
.ask-card .t{font-weight:700;margin-bottom:4px}
.ask-card .d{margin-bottom:8px;overflow-wrap:anywhere}
.ask-card .ask-acts{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:0;padding:0}
.ask-card button{height:36px;min-width:104px;padding:0 16px;border-radius:10px;border:1px solid var(--line,#E3E8F4);background:var(--card,#fff);color:var(--ink,#151C40);font:600 13px var(--body,system-ui);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.ask-card button:hover{background:var(--pan2,#EAEEFB)}
.ask-card button.ask-yes{background:#25317A;color:#fff;border-color:#25317A}
.ask-card button.ask-yes:hover{background:#34439C}
#askPanel button{min-height:32px;padding:0 12px;border-radius:10px;font-size:13px;line-height:1.2;box-shadow:none}
#askPanel .ask-head button{min-height:0;width:30px;height:30px;padding:0;border-radius:8px}
#askPanel .ask-mode button{min-height:28px;padding:0 12px;border-radius:999px}
#askPanel .ask-ref{min-height:0;height:22px;padding:0 8px;border-radius:6px;font-size:12px}
#askPanel .ask-newrow{min-height:0;padding:8px}
#askPanel .ask-row button{min-height:0;padding:4px 8px}
.ask-a code{background:var(--pan2,#EAEEFB);padding:1px 5px;border-radius:5px;font-size:12.5px}
.ask-a pre{background:#0F1430;color:#E8EBFA;padding:10px;border-radius:10px;overflow:auto;font-size:12px;margin:0 0 8px}
.ask-a pre code{background:none;padding:0}
.ask-chip{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--mut,#4D5679);background:var(--pan2,#EAEEFB);padding:4px 10px;border-radius:999px}
.ask-fig{align-self:stretch;border:1px solid var(--line,#E3E8F4);border-radius:12px;padding:10px;background:#fff}
.ask-fig img{display:block;max-width:100%;height:auto;margin:0 auto}
.ask-fig .cap{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;font-size:12.5px;color:#4D5679}
.ask-fig button,.ask-err button,.ask-empty button{border:1px solid var(--line,#E3E8F4);background:var(--card,#fff);color:inherit;border-radius:8px;padding:4px 10px;font:600 12px var(--body,system-ui);cursor:pointer}
.ask-err{align-self:stretch;border:1px solid #E7B4B0;background:#FDF0EF;color:#7A1A14;padding:10px 12px;border-radius:12px;font-size:13px}
.ask-err .ask-acts{display:flex;gap:8px;align-items:center;margin:8px 0 0;padding:0}
.ask-empty{margin:auto 0;text-align:center;color:var(--mut,#4D5679)}
.ask-empty h3{margin:0 0 6px;color:var(--ink,#151C40);font:700 16px var(--disp,system-ui)}
.ask-empty .sug{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:12px}
.ask-foot{border-top:1px solid var(--line,#E3E8F4);padding:8px 12px 12px;display:flex;flex-direction:column;gap:8px}
.ask-mode{display:inline-flex;align-self:flex-start;border:1px solid var(--line,#E3E8F4);border-radius:999px;padding:2px;background:var(--pan2,#EAEEFB)}
.ask-mode button{border:0;background:transparent;color:inherit;padding:4px 12px;border-radius:999px;font:600 12.5px var(--body,system-ui);cursor:pointer}
.ask-mode button[aria-pressed=true]{background:var(--card,#fff);box-shadow:0 1px 3px rgba(0,0,0,.15)}
.ask-att{display:flex;align-items:center;gap:8px;font-size:12.5px;background:var(--pan2,#EAEEFB);border-radius:8px;padding:4px 8px}
.ask-att button{border:0;background:none;cursor:pointer;color:inherit;display:grid;place-items:center}
.ask-att svg{width:14px;height:14px}
.ask-in{display:flex;align-items:flex-end;gap:8px}
.ask-in textarea{flex:1;resize:none;max-height:120px;min-height:38px;border:1px solid var(--line,#E3E8F4);border-radius:12px;padding:8px 12px;font:inherit;background:var(--card,#fff);color:inherit}
.ask-in .ib{width:38px;height:38px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;cursor:pointer;background:transparent;color:var(--mut,#4D5679)}
.ask-in .send{background:#25317A;color:#fff}.ask-in .send:disabled{background:#9AA3C9;cursor:default}
.ask-in svg{width:19px;height:19px}
.ask-list{flex:1;min-height:0;overflow:auto;padding:10px}
.ask-row{display:flex;align-items:center;gap:6px;padding:10px;border-radius:10px;cursor:pointer}
.ask-row:hover{background:var(--pan2,#EAEEFB)}
.ask-row .t{flex:1;min-width:0}.ask-row .t b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ask-row .t span{font-size:12px;color:var(--mut,#4D5679)}
.ask-row button{border:0;background:none;color:var(--mut,#4D5679);cursor:pointer;border-radius:8px;padding:4px 8px;font:600 12px var(--body,system-ui)}
.ask-row button:hover{background:#fff}
.ask-newrow{margin:0 0 8px;width:100%;border:1px dashed var(--line,#E3E8F4);background:none;border-radius:10px;padding:8px;font:600 13px var(--body,system-ui);cursor:pointer;color:inherit}
body:not([data-state=app]) #askBtn,body:not([data-state=app]) #askPanel{display:none!important}
@media (max-width:640px){
  #askBtn{bottom:calc(76px + env(safe-area-inset-bottom));right:12px}
  #askPanel,#askPanel.big{left:0!important;right:0!important;top:auto!important;bottom:0!important;width:100%;height:88vh;border-radius:16px 16px 0 0}
  #askPanel.mini{height:auto}
  .ask-head{cursor:default}
}
@media print{#askBtn,#askPanel{display:none!important}}
`;

const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const ibtn = (icon, label, onclick) => el('button', { type: 'button', 'aria-label': label, title: label, html: ICON[icon], onclick });

const NAMA_HALAMAN = { survei: 'Isi survei', profil: 'Profil pegawai', uji: 'Uji kebijakan', metode: 'Tentang metode', users: 'Kelola pengguna' };
let goHalaman = () => {};
function renderInline(parent, toks) {
  for (const t of toks) {
    if (t.t === 'b') parent.append(el('strong', {}, t.v));
    else if (t.t === 'code') parent.append(el('code', {}, t.v));
    else if (t.t === 'link') parent.append(el('button', { type: 'button', class: 'ask-ref', title: 'Buka ' + NAMA_HALAMAN[t.rute], onclick: () => goHalaman(t.rute) }, t.v));
    else parent.append(document.createTextNode(t.v));
  }
}
function renderMarkdown(host, text) {
  host.textContent = '';
  for (const b of parseMarkdown(text)) {
    if (b.type === 'p') { const p = el('p'); renderInline(p, b.inline); host.append(p); }
    else if (b.type === 'h') { const h = el('h' + Math.min(5, b.level + 2)); renderInline(h, b.inline); host.append(h); }
    else if (b.type === 'code') host.append(el('pre', {}, el('code', {}, b.text)));
    else { const l = el(b.type); for (const it of b.items) { const li = el('li'); renderInline(li, it); l.append(li); } host.append(l); }
  }
}

function saveBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  if (navigator.standalone) { window.open(url, '_blank'); return; } // iOS terpasang: unduhan langsung sering diblokir
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const slug = s => (s || 'gambar').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'gambar';
const svgUri = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

function svgToPng(svg, done) {
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(svg);
  const w = vb ? +vb[1] : 800, h = vb ? +vb[2] : 600, k = Math.min(2, 2000 / Math.max(w, h));
  const img = new Image();
  img.onload = () => {
    const c = el('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(b => done(b), 'image/png');
  };
  img.onerror = () => done(null);
  img.src = svgUri(svg);
}

function figure(judul, svg) {
  const v = sanitizeSvg(svg);
  if (!v.ok) return el('div', { class: 'ask-chip' }, 'Gambar ditolak: ' + v.reason);
  return el('figure', { class: 'ask-fig', style: 'margin:0' },
    el('img', { src: svgUri(v.svg), alt: judul || 'Gambar' }),
    el('div', { class: 'cap' }, el('span', {}, judul || ''), el('span', {},
      el('button', { type: 'button', onclick: () => saveBlob(slug(judul) + '.svg', new Blob([v.svg], { type: 'image/svg+xml' })) }, 'SVG'), ' ',
      el('button', { type: 'button', onclick: () => svgToPng(v.svg, b => b ? saveBlob(slug(judul) + '.png', b) : alert('PNG gagal dibuat; unduh SVG.')) }, 'PNG'))));
}

const LABEL = {navigasi: 'Membuka halaman', ambil_data: 'Mengambil data agregat', baca_kode: 'Membaca kode aplikasi', daftar_users: 'Membaca daftar akun', lihat_pegawai: 'Membaca jumlah pegawai', lihat_jawaban_saya: 'Membaca jawaban Anda', daftar_riwayat_uji: 'Membaca riwayat uji', kelola_user: 'Mengusulkan perubahan akun', atur_pegawai: 'Mengusulkan jumlah pegawai', jawaban_saya: 'Mengusulkan hapus jawaban', hapus_riwayat_uji: 'Mengusulkan hapus naskah uji'};
const POS_KEY = 'asisten.pos';

export function mountAssistant({ session, workerUrl, go, app, users, role }) {
  if (document.getElementById('askPanel')) return;
  goHalaman = r => { go(r); if (!isPhone()) return; S.mini = true; layout(); };
  document.head.append(el('style', {}, CSS));
  const store = createStore(session.F, session.db, session.uid);
  const S = { open: false, mini: false, big: false, view: 'chat', threadId: null, messages: [], mode: 'ringkas', busy: false, attach: null, abort: null, override: null, live: null };

  const msgs = el('div', { class: 'ask-msgs', 'aria-live': 'polite' });
  const list = el('div', { class: 'ask-list', hidden: true });
  const input = el('textarea', { rows: '1', placeholder: 'Tanya tentang aplikasi atau data...', 'aria-label': 'Pertanyaan' });
  const file = el('input', { type: 'file', accept: '.txt,.md,.csv,text/plain,text/markdown,text/csv', hidden: true });
  const attBox = el('div', { hidden: true });
  const sendBtn = el('button', { type: 'button', class: 'ib send', 'aria-label': 'Kirim', html: ICON.send });
  const modeBtns = { ringkas: el('button', { type: 'button' }, 'Ringkas'), mendalam: el('button', { type: 'button' }, 'Mendalam') };
  const title = el('div', { class: 'ask-title' }, 'Asisten REDCO');
  const exportBtn = ibtn('down', 'Ekspor percakapan', () => doExport());
  const head = el('div', { class: 'ask-head' }, title, ibtn('list', 'Daftar percakapan', () => toggleList()), ibtn('plus', 'Percakapan baru', () => newThread()), exportBtn, ibtn('min', 'Kecilkan', () => { S.mini = !S.mini; layout(); }), ibtn('big', 'Perbesar', () => { S.big = !S.big; S.mini = false; layout(); }), ibtn('x', 'Tutup', () => { S.open = false; layout(); }));
  const body = el('div', { class: 'ask-body' }, msgs, list,
    el('div', { class: 'ask-foot' }, el('div', { class: 'ask-mode', role: 'group', 'aria-label': 'Mode jawaban' }, modeBtns.ringkas, modeBtns.mendalam), attBox,
      el('div', { class: 'ask-in' }, el('button', { type: 'button', class: 'ib', 'aria-label': 'Lampirkan berkas', title: 'Lampirkan .txt, .md, atau .csv (maks 5 MB)', html: ICON.clip, onclick: () => file.click() }), input, sendBtn)));
  const panel = el('div', { id: 'askPanel', role: 'dialog', 'aria-label': 'Asisten REDCO', hidden: true }, head, body, file);
  const fab = el('button', { id: 'askBtn', type: 'button', 'aria-label': 'Buka asisten', html: ICON.spark + '<span>Asisten</span>', onclick: () => { S.open = true; S.mini = false; layout(); input.focus(); } });
  document.body.append(fab, panel);

  const isPhone = () => window.matchMedia('(max-width:640px)').matches;
  function place() {
    if (isPhone()) { panel.style.left = panel.style.top = ''; return; }
    const r = panel.getBoundingClientRect(), size = { w: r.width, h: r.height }, vp = { w: innerWidth, h: innerHeight };
    let pos; try { pos = JSON.parse(localStorage.getItem(POS_KEY)); } catch { pos = null; }
    if (!pos || typeof pos.x !== 'number') pos = { x: vp.w - size.w - 18, y: vp.h - size.h - 18 };
    pos = clampPosition(pos, size, vp);
    panel.style.left = pos.x + 'px'; panel.style.top = pos.y + 'px'; panel.style.right = panel.style.bottom = 'auto';
  }
  function layout() {
    panel.hidden = !S.open; fab.hidden = S.open;
    panel.classList.toggle('big', S.big); panel.classList.toggle('mini', S.mini);
    if (S.open) place();
  }
  addEventListener('resize', () => { if (S.open) place(); });

  // Seret lewat header (tidak di ponsel).
  let drag = null;
  head.addEventListener('pointerdown', e => {
    if (isPhone() || e.target.closest('button')) return;
    const r = panel.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height };
    head.setPointerCapture(e.pointerId); head.classList.add('drag');
  });
  head.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = clampPosition({ x: e.clientX - drag.dx, y: e.clientY - drag.dy }, { w: drag.w, h: drag.h }, { w: innerWidth, h: innerHeight });
    panel.style.left = p.x + 'px'; panel.style.top = p.y + 'px'; panel.style.right = panel.style.bottom = 'auto'; drag.last = p;
  });
  const endDrag = () => { if (drag?.last) localStorage.setItem(POS_KEY, JSON.stringify(drag.last)); drag = null; head.classList.remove('drag'); };
  head.addEventListener('pointerup', endDrag); head.addEventListener('pointercancel', endDrag);

  const scroll = () => { msgs.scrollTop = msgs.scrollHeight; };
  function renderMsgs() {
    msgs.textContent = '';
    if (!S.messages.length && !S.busy) {
      const sug = el('div', { class: 'sug' });
      for (const t of ['Buka halaman profil', 'Jelaskan enam pilar REDCO', 'Gambarkan alur pengisian survei']) sug.append(el('button', { type: 'button', onclick: () => { input.value = t; input.focus(); } }, t));
      msgs.append(el('div', { class: 'ask-empty' }, el('h3', {}, 'Tanya apa saja'), el('div', {}, 'Cara memakai aplikasi, arti angka, data agregat, atau minta dibukakan halaman.'), sug));
    }
    for (const m of S.messages) {
      if (m.role === 'user') msgs.append(el('div', { class: 'ask-u' }, m.content));
      else if (m.role === 'assistant') {
        if (m.content) { const a = el('div', { class: 'ask-a' }); renderMarkdown(a, m.content); msgs.append(a); }
        for (const tc of m.tool_calls || []) {
          let args = {}; try { args = JSON.parse(tc.function.arguments); } catch { /* kosong */ }
          if (tc.function.name === 'buat_gambar') msgs.append(figure(args.judul, args.svg));
          else msgs.append(el('div', { class: 'ask-chip' }, (LABEL[tc.function.name] || 'Memanggil ' + tc.function.name) + (args.rute ? ': ' + args.rute : '')));
        }
      }
    }
    if (S.live) msgs.append(S.live);
    scroll();
  }
  function showError(err, canRetry = true) {
    const box = el('div', { class: 'ask-err', role: 'alert' }, el('div', {}, el('b', {}, 'Gagal: '), err.message || err.code), el('div', { style: 'opacity:.75;font-size:12px' }, 'Kode: ' + err.code + (err.reset ? ' · reset ' + err.reset : '')));
    if (canRetry) box.append(el('div', { class: 'ask-acts' }, el('button', { type: 'button', onclick: () => send('', { retry: true }) }, 'Coba lagi')));
    msgs.append(box); scroll();
  }
  function setBusy(b) { S.busy = b; sendBtn.innerHTML = b ? ICON.stop : ICON.send; sendBtn.setAttribute('aria-label', b ? 'Hentikan' : 'Kirim'); sendBtn.disabled = false; }

  const cariInstansi = x => app.instansi().find(o => o.label === x || o.key === x) || null;
  const BACA = {
    daftar_users: async () => JSON.stringify(await users.once()),
    lihat_pegawai: async a => { const k = cariInstansi(a.instansi); return k ? JSON.stringify({instansi: k.label, total: app.pegawaiTotal(k.key)}) : 'Instansi tidak dikenal: ' + a.instansi; },
    lihat_jawaban_saya: async () => JSON.stringify(app.jawabanSaya()),
    daftar_riwayat_uji: async () => JSON.stringify(app.riwayatUji())
  };
  const TULIS = {
    kelola_user: async a => {
      if (a.aksi === 'tambah') await users.add(a.email, a.peran);
      else if (a.aksi === 'ubah_peran') await users.setRole(a.email, a.from, a.peran);
      else await users.remove(a.email, a.from);
      return 'Berhasil: ' + describeAction('kelola_user', a);
    },
    atur_pegawai: async a => { await app.setPegawaiTotal(cariInstansi(a.instansi).key, a.total); return 'Berhasil: ' + describeAction('atur_pegawai', a); },
    jawaban_saya: async () => { await app.hapusJawabanSaya(); return 'Berhasil: jawaban survei Anda dihapus.'; },
    hapus_riwayat_uji: async a => { await app.hapusRiwayatUji(a.judul); return 'Berhasil: ' + describeAction('hapus_riwayat_uji', a); }
  };

  // Kartu konfirmasi: perubahan tulis hanya jalan bila pengguna menyetujui. Stop membatalkan kartu.
  function konfirmasi(teks, signal) {
    return new Promise(resolve => {
      let box;
      const fin = v => { box?.remove(); signal?.removeEventListener('abort', batal); resolve(v); };
      const batal = () => fin(false);
      box = el('div', {class: 'ask-card', role: 'alertdialog', 'aria-label': 'Konfirmasi perubahan'},
        el('div', {class: 't'}, 'Asisten mengusulkan perubahan'),
        el('div', {class: 'd'}, teks),
        el('div', {class: 'ask-acts'}, el('button', {type: 'button', class: 'ask-yes', onclick: () => fin(true)}, 'Setujui'), el('button', {type: 'button', onclick: () => fin(false)}, 'Batal')));
      signal?.addEventListener('abort', batal);
      msgs.append(box); scroll();
    });
  }

  async function handleClientTool(e) {
    const a = e.input || {};
    if (e.name === 'navigasi') {
      const r = a.rute;
      if (!isAllowedRoute(r)) return 'Rute tidak diizinkan: ' + r;
      go(r); return `Halaman ${r} dibuka.`;
    }
    if (e.name === 'buat_gambar') {
      const v = sanitizeSvg(a.svg);
      if (!v.ok) return 'Gambar ditolak: ' + v.reason;
      return 'Gambar ditampilkan kepada pengguna.';
    }
    if (BACA[e.name]) return BACA[e.name](a);
    if (TULIS[e.name]) {
      const args = {...a};
      if (e.name === 'atur_pegawai') { const k = cariInstansi(args.instansi); if (k) args.instansi = k.label; }
      if (e.name === 'kelola_user' && typeof args.email === 'string') args.email = args.email.trim().toLowerCase();
      const ctx = {role, myEmail: users.me(), instansi: app.instansi().map(o => o.label), targetRole: null};
      if (e.name === 'kelola_user' && args.aksi !== 'tambah') {
        ctx.targetRole = (await users.once()).find(x => x.email === args.email)?.role || null;
        if (!ctx.targetRole) return 'Ditolak: akun tidak ditemukan: ' + args.email;
      }
      const v = validateAction(e.name, args, ctx);
      if (!v.ok) return 'Ditolak: ' + v.reason;
      if (e.name === 'hapus_riwayat_uji' && !app.riwayatUji().some(x => x.judul === v.args.judul)) return 'Ditolak: naskah tidak ditemukan: ' + v.args.judul;
      if (e.name === 'jawaban_saya' && !app.jawabanSaya().ada) return 'Ditolak: Anda belum punya jawaban survei.';
      const setuju = await konfirmasi(describeAction(e.name, v.args), S.abort?.signal);
      if (!setuju) return 'Ditolak pengguna: perubahan tidak dijalankan.';
      try { return await TULIS[e.name]({...v.args, from: ctx.targetRole}); }
      catch (x) { return 'Gagal: ' + (x?.message || x); }
    }
    return 'Tool tidak dikenal: ' + e.name;
  }

  async function send(raw, { retry = false } = {}) {
    if (S.busy) { S.abort?.abort(); return; }
    if (!retry) {
      const q = (raw || '').trim();
      if (!q && !S.attach) return;
      if (!S.threadId) { const judul = (q || S.attach.name).slice(0, 40); S.threadId = await store.create(judul, S.mode); title.textContent = judul; }
      const pertanyaan = q || 'Tolong baca lampiran ini.';
      const user = { role: 'user', content: pertanyaan + (S.attach ? `\n\n[Lampiran: ${S.attach.name}${S.attach.note ? ' — ' + S.attach.note : ''}]` : '') };
      await store.append(S.threadId, user); S.messages.push(user);
      S.override = S.attach ? { index: S.messages.length - 1, content: pertanyaan + '\n\n' + S.attach.text } : null;
      S.attach = null; input.value = ''; input.style.height = ''; drawAttach();
    } else {
      await store.removeLastAssistant(S.threadId);
      S.messages = await store.loadMessages(S.threadId);
    }
    S.abort = new AbortController(); setBusy(true);
    S.live = el('div', { class: 'ask-a' }); let teks = '';
    renderMsgs();
    const kirim = S.messages.map((m, i) => (S.override && i === S.override.index ? { ...m, content: S.override.content } : m));
    const hasil = await runTurn({
      mode: S.mode, messages: trimHistory(kirim),
      post: async (m, mode) => fetch(workerUrl.replace(/\/$/, '') + '/chat', { method: 'POST', signal: S.abort.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await session.getIdToken() }, body: JSON.stringify({ mode, messages: m }) }),
      handleClientTool: async e => {
        try { return await handleClientTool(e); }
        catch (x) { const m = x?.message || String(x); msgs.append(el('div', {class: 'ask-err', role: 'alert'}, el('b', {}, 'Alat ' + e.name + ' gagal: '), m)); scroll(); throw x; }
      },
      onEvent: e => { teks += e.delta; renderMarkdown(S.live, teks); scroll(); }
    });
    const dihentikan = S.abort.signal.aborted;
    S.live = null; setBusy(false);
    if (hasil.ok) {
      for (const m of hasil.produced) { await store.append(S.threadId, m); S.messages.push(m); }
      renderMsgs();
    } else {
      renderMsgs();
      if (dihentikan) msgs.append(el('div', { class: 'ask-chip' }, 'Dihentikan.'));
      else showError(hasil.error);
    }
  }

  function drawAttach() {
    attBox.hidden = !S.attach; attBox.textContent = '';
    if (S.attach) attBox.append(el('div', { class: 'ask-att' }, el('span', { style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, S.attach.name + (S.attach.note ? ' — ' + S.attach.note : '')), el('button', { type: 'button', 'aria-label': 'Buang lampiran', html: ICON.x, onclick: () => { S.attach = null; drawAttach(); } })));
  }
  file.addEventListener('change', async () => {
    const f = file.files[0]; file.value = '';
    if (!f) return;
    const v = validateUpload(f.name, f.size);
    if (!v.ok) { showError({ code: 'lampiran_ditolak', message: v.reason }, false); return; }
    const p = prepareAttachment(f.name, await f.text());
    if (!p.text) { showError({ code: 'lampiran_kosong', message: p.note }, false); return; }
    S.attach = { name: f.name, text: p.text, note: p.note }; drawAttach();
  });

  async function openThread(id) {
    S.threadId = id; S.messages = await store.loadMessages(id); S.override = null;
    const t = (await store.list()).find(x => x.id === id); title.textContent = t?.judul || 'Asisten REDCO';
    S.view = 'chat'; syncView(); renderMsgs();
  }
  function newThread() { S.threadId = null; S.messages = []; S.override = null; S.attach = null; drawAttach(); title.textContent = 'Asisten REDCO'; S.view = 'chat'; syncView(); renderMsgs(); input.focus(); }
  function syncView() { msgs.hidden = S.view !== 'chat'; list.hidden = S.view !== 'list'; body.querySelector('.ask-foot').hidden = S.view !== 'chat'; }
  async function toggleList() {
    if (S.view === 'list') { S.view = 'chat'; syncView(); return; }
    S.view = 'list'; syncView(); list.textContent = 'Memuat...';
    let th; try { th = await store.list(); } catch (e) { list.textContent = 'Riwayat tidak dapat dimuat.'; return; }
    list.textContent = '';
    list.append(el('button', { type: 'button', class: 'ask-newrow', onclick: newThread }, '+ Percakapan baru'));
    if (!th.length) list.append(el('div', { class: 'ask-chip' }, 'Belum ada percakapan.'));
    for (const t of th) {
      const del = el('button', { type: 'button', 'aria-label': 'Hapus percakapan' }, 'Hapus');
      let armed = false;
      del.addEventListener('click', async e => {
        e.stopPropagation();
        if (!armed) { armed = true; del.textContent = 'Yakin?'; setTimeout(() => { armed = false; del.textContent = 'Hapus'; }, 3000); return; }
        await store.remove(t.id);
        if (S.threadId === t.id) { S.threadId = null; S.messages = []; S.override = null; title.textContent = 'Asisten REDCO'; renderMsgs(); }
        S.view = 'chat'; await toggleList();
      });
      const waktu = t.diubah?.toDate ? t.diubah.toDate().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '';
      list.append(el('div', { class: 'ask-row', onclick: () => openThread(t.id) }, el('div', { class: 't' }, el('b', {}, t.judul || 'Tanpa judul'), el('span', {}, waktu)), del));
    }
  }
  function doExport() {
    if (!S.messages.length) return;
    saveBlob('asisten-' + slug(title.textContent) + '.md', new Blob([toMarkdown({ judul: title.textContent, pesan: S.messages })], { type: 'text/markdown;charset=utf-8' }));
  }

  for (const [k, b] of Object.entries(modeBtns)) b.addEventListener('click', () => { S.mode = k; syncMode(); });
  const syncMode = () => { for (const [k, b] of Object.entries(modeBtns)) b.setAttribute('aria-pressed', String(S.mode === k)); };
  sendBtn.addEventListener('click', () => send(input.value));
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });
  syncMode(); syncView(); renderMsgs(); layout();
  return { open: () => { S.open = true; layout(); } };
}
