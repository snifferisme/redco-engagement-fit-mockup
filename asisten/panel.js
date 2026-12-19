// Panel asisten AI (hanya Owner/Admin). Dimuat sebagai ES module oleh index.html bila peran sesuai.
import { trimHistory, validateUpload, prepareAttachment, sanitizeSvg, toMarkdown, isAllowedRoute, parseMarkdown, defaultRect, maximizeRect, clampRect, resizeRect, stripReasoning } from './lib.js';
import { createStore } from './store.js';
import { runTurn } from './turn.js';
import { validateAction, describeAction } from './actions.js';

const svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const ICON = {
  spark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10l-6.3 1.7L12 18l-2.2-6.3L3.5 10l6.3-1.7z"/><path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z" opacity=".7"/></svg>',
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  down: svg('<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>'),
  min: svg('<path d="M6 18h12"/>'),
  max: svg('<rect x="5" y="5" width="14" height="14" rx="2"/>'),
  restore: svg('<rect x="9" y="9" width="10" height="10" rx="2"/><path d="M5 15V7a2 2 0 012-2h8"/>'),
  reset: svg('<path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8"/><path d="M3 3v5h5"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  clip: svg('<path d="M21 12.5l-8.6 8.6a5 5 0 01-7-7l9-9a3.3 3.3 0 014.7 4.7l-9 9a1.7 1.7 0 01-2.4-2.4l8.3-8.3"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>'),
  check: svg('<path d="M5 12l4 4 10-10"/>'),
  chevron: svg('<path d="M6 9l6 6 6-6"/>'),
  send: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20l18-8L3 4v6l11 2-11 2z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>'
};

// Semua aturan dikunci di bawah #askPanel / #askBtn agar tidak bentrok dengan kelas global aplikasi
// (button, .row, .ok, ...). Memakai CSS bersarang, sama seperti light-dark() yang sudah dipakai aplikasi.
// REFA: potret ilustrasi asisten (ikon tombol dan kepala panel), disematkan agar tidak perlu berkas tambahan.
const REFA = 'data:image/webp;base64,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';
const HERO = new URL('./refa.webp', import.meta.url).href; // ilustrasi REFA untuk latar panel saat percakapan kosong // dimuat hanya saat panel tampil (latar CSS pada elemen display:none tidak diunduh)
const CSS = `
#askBtn{position:fixed;right:18px;bottom:18px;z-index:55;display:block;width:62px;height:62px;min-height:0;margin:0;padding:0;border:3px solid #fff;border-radius:50%;background:#25317A;box-shadow:0 12px 28px -8px rgba(21,28,64,.5),0 0 0 1px rgba(37,49,122,.14);cursor:pointer;transition:transform .18s ease,box-shadow .18s ease}
#askBtn{touch-action:none;-webkit-user-select:none;user-select:none}
#askBtn.drag{cursor:grabbing;transform:scale(1.08);box-shadow:0 20px 40px -10px rgba(21,28,64,.6),0 0 0 1px rgba(37,49,122,.14);transition:none}
#askBtn img{display:block;width:100%;height:100%;border-radius:50%;object-fit:cover;background:#EEF1FA;pointer-events:none}
#askBtn:hover{background:#25317A;transform:translateY(-2px) scale(1.05);box-shadow:0 16px 32px -8px rgba(21,28,64,.55),0 0 0 1px rgba(37,49,122,.14)}
#askPanel .ask-av{width:28px;height:28px;border-radius:50%;object-fit:cover;background:#EEF1FA;flex:none;margin-right:8px;box-shadow:0 0 0 2px rgba(255,255,255,.85)}
#askBtn:focus-visible{outline:3px solid #F6B04A;outline-offset:3px}
#askBtn .dot{display:none;position:absolute;top:-1px;right:-1px;width:14px;height:14px;border-radius:50%;background:#F6B04A;box-shadow:0 0 0 2.5px #fff}
#askBtn.attn .dot{display:block;animation:askpulse 1.4s ease-in-out infinite}
#askBtn[hidden]{display:none}
@keyframes askpulse{50%{transform:scale(1.35);opacity:.7}}
@keyframes asktype{0%,60%,100%{opacity:.25;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}
#askPanel{position:fixed;z-index:60;display:flex;flex-direction:column;width:400px;height:640px;background:var(--card,#fff);color:var(--ink,#151C40);border:1px solid var(--line,#E3E8F4);border-radius:16px;box-shadow:0 18px 48px rgba(21,28,64,.32);overflow:hidden;font-size:14px;line-height:1.45}
#askPanel[hidden]{display:none}
#askPanel button{min-height:0;margin:0;padding:0;border:0;background:none;border-radius:0;font:inherit;color:inherit;box-shadow:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none}
#askPanel button:focus-visible,#askPanel a:focus-visible{outline:2px solid #F6B04A;outline-offset:2px}
#askPanel button:disabled{opacity:.45;cursor:default}
#askPanel svg{width:18px;height:18px;flex:none}
#askPanel .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#askPanel .ask-head{flex:none;display:flex;align-items:center;gap:2px;height:48px;padding:0 8px 0 14px;background:#0F1430;color:#fff;cursor:grab;touch-action:none;user-select:none}
#askPanel .ask-head.drag{cursor:grabbing}
#askPanel .ask-title{flex:1;min-width:0;font:700 14px var(--disp,system-ui);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#askPanel .hb{width:32px;height:32px;border-radius:8px;color:#fff;opacity:.9;cursor:pointer}
#askPanel .hb:hover{background:rgba(255,255,255,.15);opacity:1}
#askPanel .hb.close:hover{background:#B3261E}
#askPanel .hb[hidden]{display:none}
#askPanel .hsep{width:1px;height:18px;margin:0 4px;background:rgba(255,255,255,.22)}
#askPanel .ask-rz{position:absolute;z-index:4;touch-action:none}
#askPanel .ask-rz[data-h=n]{top:0;left:14px;right:14px;height:6px;cursor:ns-resize}
#askPanel .ask-rz[data-h=s]{bottom:0;left:14px;right:14px;height:6px;cursor:ns-resize}
#askPanel .ask-rz[data-h=e]{right:0;top:14px;bottom:14px;width:6px;cursor:ew-resize}
#askPanel .ask-rz[data-h=w]{left:0;top:14px;bottom:14px;width:6px;cursor:ew-resize}
#askPanel .ask-rz[data-h=ne]{top:0;right:0;width:14px;height:14px;cursor:nesw-resize}
#askPanel .ask-rz[data-h=sw]{bottom:0;left:0;width:14px;height:14px;cursor:nesw-resize}
#askPanel .ask-rz[data-h=nw]{top:0;left:0;width:14px;height:14px;cursor:nwse-resize}
#askPanel .ask-rz[data-h=se]{bottom:0;right:0;width:14px;height:14px;cursor:nwse-resize}
#askPanel.max .ask-rz{display:none}
#askPanel .ask-body{flex:1;min-height:0;display:flex;flex-direction:column}
#askPanel .ask-msgwrap{position:relative;flex:1;min-height:0;display:flex;container-type:size}
#askPanel .ask-hero{position:absolute;top:0;left:0;right:0;height:clamp(170px,62cqh,420px);pointer-events:none;opacity:0;transition:opacity .3s ease;overflow:hidden}
#askPanel .ask-msgwrap.empty .ask-hero{opacity:1}
#askPanel .ask-hero::before{content:'';position:absolute;top:0;bottom:0;left:50%;aspect-ratio:1;transform:translateX(-50%);background:url("${HERO}") center / 100% 100% no-repeat;-webkit-mask-image:radial-gradient(ellipse 50% 60% at 50% 38%,#000 50%,transparent 100%);mask-image:radial-gradient(ellipse 50% 60% at 50% 38%,#000 50%,transparent 100%)}
#askPanel .ask-hero::after{content:'';position:absolute;inset:0;background:linear-gradient(to bottom,rgb(15 20 48/.4),transparent 34%),light-dark(transparent,rgb(11 15 36/.34))}
:root[data-theme=dark] #askPanel .ask-hero::before{filter:brightness(.8) saturate(.9)}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) #askPanel .ask-hero::before{filter:brightness(.8) saturate(.9)}}
@media (prefers-reduced-motion:reduce){#askPanel .ask-hero{transition:none}}
@container (max-height:340px){#askPanel .ask-hero{opacity:0}#askPanel .ask-msgwrap.empty .ask-hero{opacity:.4}#askPanel .ask-empty .desc{display:none}}
#askPanel .ask-msgwrap[hidden]{display:none}
#askPanel .ask-msgs{position:relative;z-index:1;flex:1;min-width:0;overflow:auto;padding:14px 14px 10px;display:flex;flex-direction:column;gap:12px;overscroll-behavior:contain}
#askPanel .ask-msgs[hidden],#askPanel .ask-list[hidden],#askPanel .ask-foot[hidden]{display:none}
#askPanel .ask-down{z-index:2;position:absolute;left:50%;bottom:10px;transform:translateX(-50%);width:34px;height:34px;border-radius:50%;background:var(--card,#fff);border:1px solid var(--line,#E3E8F4);box-shadow:0 4px 12px rgba(21,28,64,.2);color:var(--ink,#151C40)}
#askPanel .ask-down[hidden]{display:none}
#askPanel .ask-u{align-self:flex-end;max-width:88%;background:var(--navy,#25317A);color:#fff;padding:9px 13px;border-radius:16px 16px 4px 16px;white-space:pre-wrap;overflow-wrap:anywhere}
#askPanel .ask-ma{display:flex;flex-direction:column;gap:2px;align-self:stretch;min-width:0}
#askPanel .ask-act{display:flex;gap:2px;opacity:.7}
#askPanel .ask-ma:hover .ask-act,#askPanel .ask-act:focus-within{opacity:1}
#askPanel .ask-a{align-self:stretch;min-width:0;overflow-wrap:anywhere;line-height:1.55}
#askPanel .ask-a>:last-child{margin-bottom:0}
#askPanel .ask-a p{margin:0 0 8px}
#askPanel .ask-a h3,#askPanel .ask-a h4,#askPanel .ask-a h5{margin:10px 0 6px;font-family:var(--disp,system-ui);line-height:1.3}
#askPanel .ask-a ul,#askPanel .ask-a ol{margin:0 0 8px;padding-left:22px}
#askPanel .ask-a li{margin:2px 0}
#askPanel .ask-a li>ul,#askPanel .ask-a li>ol{margin:4px 0 2px}
#askPanel .ask-a li.task{list-style:none;margin-left:-18px}
#askPanel .ask-a li.task input{margin:0 6px 0 0;vertical-align:-2px}
#askPanel .ask-a blockquote{margin:0 0 8px;padding:2px 12px;border-left:3px solid var(--sky,#6F82DA);color:var(--mut,#4D5679)}
#askPanel .ask-a hr{border:0;border-top:1px solid var(--line,#E3E8F4);margin:10px 0}
#askPanel .ask-a code{background:var(--pan2,#EAEEFB);padding:1px 5px;border-radius:5px;font-size:12.5px}
#askPanel .ask-a s{opacity:.7}
#askPanel .ask-ext{color:var(--navy,#25317A);text-decoration:underline;text-underline-offset:2px;word-break:break-all}
#askPanel .ask-ext small{color:var(--mut,#4D5679);font-size:11.5px;margin-left:3px;text-decoration:none;display:inline-block}
#askPanel .ask-code{margin:0 0 8px;border-radius:10px;overflow:hidden;background:#0F1430;color:#E8EBFA}
#askPanel .ask-code .bar{display:flex;align-items:center;justify-content:space-between;min-height:30px;padding:0 6px 0 12px;background:rgba(255,255,255,.08);font:600 11.5px var(--body,system-ui)}
#askPanel .ask-code .cp{height:24px;padding:0 8px;border-radius:6px;font:600 11.5px var(--body,system-ui);color:#E8EBFA}
#askPanel .ask-code .cp:hover{background:rgba(255,255,255,.14)}
#askPanel .ask-code .cp svg{width:13px;height:13px}
#askPanel .ask-code pre{margin:0;padding:10px 12px;overflow:auto;font-size:12px;line-height:1.5}
#askPanel .ask-code pre code{background:none;padding:0;color:inherit;font-size:inherit}
#askPanel .ask-tbl{margin:0 0 8px;overflow:auto;border:1px solid var(--line,#E3E8F4);border-radius:10px}
#askPanel .ask-tbl table{border-collapse:collapse;width:100%;font-size:13px}
#askPanel .ask-tbl th,#askPanel .ask-tbl td{padding:6px 10px;border-bottom:1px solid var(--line,#E3E8F4);text-align:left;vertical-align:top}
#askPanel .ask-tbl th{background:var(--pan2,#EAEEFB);font-weight:700;white-space:nowrap}
#askPanel .ask-tbl tr:last-child td{border-bottom:0}
#askPanel .ask-slow{font-size:12px;color:var(--mut,#4D5679)}
#askPanel .ask-typing{display:inline-flex;gap:4px;padding:8px 0}
#askPanel .ask-typing i{width:6px;height:6px;border-radius:50%;background:var(--mut,#4D5679);animation:asktype 1.2s infinite ease-in-out}
#askPanel .ask-typing i:nth-child(2){animation-delay:.15s}
#askPanel .ask-typing i:nth-child(3){animation-delay:.3s}
#askPanel .ask-btn{height:34px;padding:0 14px;border-radius:10px;border:1px solid var(--line,#E3E8F4);background:var(--card,#fff);color:var(--ink,#151C40);font:600 13px var(--body,system-ui)}
#askPanel .ask-btn:hover{background:var(--pan2,#EAEEFB)}
#askPanel .ask-btn.pri{background:#25317A;border-color:#25317A;color:#fff}
#askPanel .ask-btn.pri:hover{background:#34439C}
#askPanel .ask-btn.sm{height:28px;padding:0 10px;border-radius:8px;font-size:12px}
#askPanel .ask-btn.sm svg{width:14px;height:14px}
#askPanel .ask-btn.ghost{border-color:transparent;background:transparent;color:var(--mut,#4D5679)}
#askPanel .ask-btn.ghost:hover{background:var(--pan2,#EAEEFB);color:var(--ink,#151C40)}
#askPanel .ask-ref{display:inline-flex;height:22px;margin:0 2px;padding:0 8px;border:1px solid #25317A;border-radius:6px;background:var(--card,#fff);color:#25317A;font:600 12px var(--body,system-ui);vertical-align:1px}
#askPanel .ask-ref:hover{background:#25317A;color:#fff}
#askPanel .ask-chip{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--mut,#4D5679);background:var(--pan2,#EAEEFB);padding:4px 10px;border-radius:999px}
#askPanel .ask-fig{align-self:stretch;margin:0;border:1px solid var(--line,#E3E8F4);border-radius:12px;padding:10px;background:#fff}
#askPanel .ask-fig img{display:block;max-width:100%;height:auto;margin:0 auto}
#askPanel .ask-fig .cap{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;font-size:12.5px;color:#4D5679}
#askPanel .ask-fig .cap span:last-child{display:flex;gap:6px}
#askPanel .ask-err{align-self:stretch;border:1px solid #E7B4B0;background:#FDF0EF;color:#7A1A14;padding:10px 12px;border-radius:12px;font-size:13px}
#askPanel .ask-acts{display:flex;align-items:center;gap:8px;margin:8px 0 0}
#askPanel .ask-card{align-self:stretch;border:1px solid #F2C14E;background:var(--note,#FBF3DE);color:var(--notei,#5E4E1F);border-radius:12px;padding:12px 14px;font-size:13px}
#askPanel .ask-card .t{font-weight:700;margin-bottom:4px}
#askPanel .ask-card .d{margin-bottom:10px;overflow-wrap:anywhere}
#askPanel .ask-card .ask-acts{justify-content:flex-end;margin:0}
#askPanel .ask-card .ask-btn{min-width:104px}
#askPanel .ask-empty{margin:auto 0 0;padding-top:12px;text-align:center;color:var(--mut,#4D5679)}
#askPanel .ask-empty h3{margin:0 0 6px;color:var(--ink,#151C40);font:700 16px var(--disp,system-ui)}
#askPanel .ask-empty .sug{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:14px}
#askPanel .ask-pill{height:32px;padding:0 14px;border-radius:999px;border:1px solid var(--line,#E3E8F4);background:var(--card,#fff);color:var(--ink,#151C40);font:600 12.5px var(--body,system-ui)}
#askPanel .ask-pill:hover{background:var(--pan2,#EAEEFB)}
#askPanel .ask-foot{flex:none;border-top:1px solid var(--line,#E3E8F4);padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;background:var(--card,#fff)}
#askPanel .ask-seg{display:inline-flex;align-self:flex-start;gap:2px;padding:2px;border-radius:999px;background:var(--pan2,#EAEEFB)}
#askPanel .ask-seg button{height:26px;padding:0 12px;border-radius:999px;font:600 12.5px var(--body,system-ui);color:var(--mut,#4D5679)}
#askPanel .ask-seg button[aria-pressed=true]{background:var(--card,#fff);color:var(--ink,#151C40);box-shadow:0 1px 3px rgba(21,28,64,.2)}
#askPanel .ask-att{display:flex;align-items:center;gap:8px;font-size:12.5px;background:var(--pan2,#EAEEFB);border-radius:8px;padding:4px 6px 4px 10px}
#askPanel .ask-att button{width:24px;height:24px;border-radius:6px}
#askPanel .ask-att button:hover{background:rgba(0,0,0,.08)}
#askPanel .ask-att svg{width:14px;height:14px}
#askPanel .ask-in{display:flex;align-items:flex-end;gap:4px;padding:4px;border:1px solid var(--line,#E3E8F4);border-radius:14px;background:var(--card,#fff)}
#askPanel .ask-in:focus-within{border-color:var(--navy,#25317A)}
#askPanel .ask-in textarea{flex:1;min-width:0;resize:none;border:0;outline:0;background:transparent;font:inherit;color:inherit;padding:8px 6px;min-height:36px;max-height:120px;line-height:1.4}
#askPanel .ask-in .ib{width:36px;height:36px;border-radius:10px;color:var(--mut,#4D5679)}
#askPanel .ask-in .ib:hover{background:var(--pan2,#EAEEFB);color:var(--ink,#151C40)}
#askPanel .ask-in .send{background:#25317A;color:#fff}
#askPanel .ask-in .send:hover{background:#34439C;color:#fff}
#askPanel .ask-in .send:disabled{background:#9AA3C9}
#askPanel .ask-list{flex:1;min-height:0;overflow:auto;padding:10px}
#askPanel .ask-row{display:flex;align-items:center;gap:6px;padding:10px;border-radius:10px;cursor:pointer}
#askPanel .ask-row:hover{background:var(--pan2,#EAEEFB)}
#askPanel .ask-row .t{flex:1;min-width:0}
#askPanel .ask-row .t b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#askPanel .ask-row .t span{font-size:12px;color:var(--mut,#4D5679)}
#askPanel .ask-newrow{width:100%;margin:0 0 8px;border-style:dashed}
@media (max-width:640px){
  #askBtn{bottom:calc(84px + env(safe-area-inset-bottom));right:12px;width:56px;height:56px}
  #askPanel,#askPanel.max{left:0!important;right:0!important;top:auto!important;bottom:0!important;width:100%!important;height:88vh!important;border-radius:16px 16px 0 0}
  #askPanel.max{top:0!important;height:100dvh!important;border-radius:0}
  #askPanel .ask-head{cursor:default}
  #askPanel .ask-rz{display:none}
}
@media (prefers-reduced-motion:reduce){#askBtn.attn .dot,#askPanel .ask-typing i{animation:none}}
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
const ibtn = (icon, label, onclick, cls = 'hb') => el('button', { type: 'button', class: cls, 'aria-label': label, title: label, html: ICON[icon], onclick });

function salin(text, btn) {
  const asli = btn.innerHTML;
  const ok = () => { btn.innerHTML = ICON.check + '<span>Disalin</span>'; setTimeout(() => { btn.innerHTML = asli; }, 1500); };
  const cadangan = () => {
    const t = el('textarea', { style: 'position:fixed;opacity:0;top:0;left:0' }); t.value = text; document.body.append(t); t.select();
    try { if (document.execCommand('copy')) ok(); } catch { /* tak ada izin */ } t.remove();
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(ok, cadangan); else cadangan();
}

const NAMA_HALAMAN = { survei: 'Isi survei', profil: 'Profil pegawai', uji: 'Uji kebijakan', metode: 'Tentang metode', users: 'Kelola pengguna' };
let goHalaman = () => {};
function renderInline(parent, toks) {
  for (const t of toks) {
    if (t.t === 'b') parent.append(el('strong', {}, t.v));
    else if (t.t === 'i') parent.append(el('em', {}, t.v));
    else if (t.t === 'bi') parent.append(el('strong', {}, el('em', {}, t.v)));
    else if (t.t === 's') parent.append(el('s', {}, t.v));
    else if (t.t === 'code') parent.append(el('code', {}, t.v));
    else if (t.t === 'br') parent.append(el('br'));
    else if (t.t === 'link') parent.append(el('button', { type: 'button', class: 'ask-ref', title: 'Buka ' + NAMA_HALAMAN[t.rute], onclick: () => goHalaman(t.rute) }, t.v));
    else if (t.t === 'ext') {
      const a = el('a', { class: 'ask-ext', href: t.url, target: '_blank', rel: 'noopener noreferrer nofollow', title: t.url }, t.v);
      if (!t.bare && !t.v.toLowerCase().includes(t.host.toLowerCase())) a.append(el('small', {}, '(' + t.host + ')'));
      parent.append(a);
    } else parent.append(document.createTextNode(t.v));
  }
}
function renderBlocks(host, blocks) {
  for (const b of blocks) {
    if (b.type === 'p') { const p = el('p'); renderInline(p, b.inline); host.append(p); }
    else if (b.type === 'h') { const h = el('h' + Math.min(5, b.level + 2)); renderInline(h, b.inline); host.append(h); }
    else if (b.type === 'hr') host.append(el('hr'));
    else if (b.type === 'quote') { const q = el('blockquote'); renderBlocks(q, b.blocks); host.append(q); }
    else if (b.type === 'code') {
      host.append(el('div', { class: 'ask-code' },
        el('div', { class: 'bar' }, el('span', {}, b.lang || 'kode'), el('button', { type: 'button', class: 'cp', html: ICON.copy + '<span>Salin</span>', onclick: e => salin(b.text, e.currentTarget) })),
        el('pre', {}, el('code', {}, b.text))));
    } else if (b.type === 'table') {
      const th = el('tr'), tb = el('tbody');
      b.head.forEach((c, k) => { const x = el('th', { scope: 'col' }); if (b.align[k]) x.style.textAlign = b.align[k]; renderInline(x, c); th.append(x); });
      for (const r of b.rows) { const tr = el('tr'); r.forEach((c, k) => { const x = el('td'); if (b.align[k]) x.style.textAlign = b.align[k]; renderInline(x, c); tr.append(x); }); tb.append(tr); }
      host.append(el('div', { class: 'ask-tbl' }, el('table', {}, el('thead', {}, th), tb)));
    } else if (b.type === 'ul' || b.type === 'ol') {
      const l = el(b.type); if (b.start) l.setAttribute('start', String(b.start));
      for (const it of b.items) {
        const li = el('li');
        if (it.checked !== null && it.checked !== undefined) { li.className = 'task'; li.append(el('input', { type: 'checkbox', disabled: true, checked: it.checked || null, 'aria-label': it.checked ? 'selesai' : 'belum' })); }
        renderInline(li, it.inline);
        for (const sub of it.sub) renderBlocks(li, [sub]);
        l.append(li);
      }
      host.append(l);
    }
  }
}
function renderMarkdown(host, text) { host.textContent = ''; renderBlocks(host, parseMarkdown(text)); }

function saveBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  if (navigator.standalone) { window.open(url, '_blank'); return; } // iOS terpasang: unduhan langsung sering diblokir
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const slug = s => (s || 'gambar').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'gambar';
const svgUri = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

function svgToPng(svgText, done) {
  const vb = /viewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(svgText);
  const w = vb ? +vb[1] : 800, h = vb ? +vb[2] : 600, k = Math.min(2, 2000 / Math.max(w, h));
  const img = new Image();
  img.onload = () => {
    const c = el('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(b => done(b), 'image/png');
  };
  img.onerror = () => done(null);
  img.src = svgUri(svgText);
}

function figure(judul, svgText) {
  const v = sanitizeSvg(svgText);
  if (!v.ok) return el('div', { class: 'ask-chip' }, 'Gambar ditolak: ' + v.reason);
  return el('figure', { class: 'ask-fig' },
    el('img', { src: svgUri(v.svg), alt: judul || 'Gambar' }),
    el('div', { class: 'cap' }, el('span', {}, judul || ''), el('span', {},
      el('button', { type: 'button', class: 'ask-btn sm', onclick: () => saveBlob(slug(judul) + '.svg', new Blob([v.svg], { type: 'image/svg+xml' })) }, 'SVG'),
      el('button', { type: 'button', class: 'ask-btn sm', onclick: () => svgToPng(v.svg, b => b ? saveBlob(slug(judul) + '.png', b) : alert('PNG gagal dibuat; unduh SVG.')) }, 'PNG'))));
}

const LABEL = {navigasi: 'Membuka halaman', ambil_data: 'Mengambil data agregat', baca_kode: 'Membaca kode aplikasi', daftar_users: 'Membaca daftar akun', lihat_pegawai: 'Membaca jumlah pegawai', lihat_jawaban_saya: 'Membaca jawaban Anda', daftar_riwayat_uji: 'Membaca riwayat uji', kelola_user: 'Mengusulkan perubahan akun', atur_pegawai: 'Mengusulkan jumlah pegawai', jawaban_saya: 'Mengusulkan hapus jawaban', hapus_riwayat_uji: 'Mengusulkan hapus naskah uji'};
const RECT_KEY = 'asisten.rect';
const MINSZ = { w: 340, h: 420 };
const HANDLES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

export function mountAssistant({ session, workerUrl, go, app, users, role }) {
  if (document.getElementById('askPanel')) return;
  goHalaman = r => { go(r); if (isPhone()) minimize(); };
  document.head.append(el('style', {}, CSS));
  const store = createStore(session.F, session.db, session.uid);
  const S = { open: false, win: 'normal', rect: null, view: 'chat', threadId: null, messages: [], mode: 'ringkas', busy: false, pending: 0, attach: null, abort: null, override: null, live: null, stick: true };

  const msgs = el('div', { class: 'ask-msgs' });
  const downBtn = el('button', { type: 'button', class: 'ask-down', 'aria-label': 'Ke pesan terbaru', title: 'Ke pesan terbaru', html: ICON.chevron, hidden: true });
  const status = el('div', { class: 'sr', role: 'status' });
  const list = el('div', { class: 'ask-list', hidden: true });
  const input = el('textarea', { rows: '1', placeholder: 'Tanya tentang aplikasi atau data...', 'aria-label': 'Pertanyaan' });
  const file = el('input', { type: 'file', accept: '.txt,.md,.csv,text/plain,text/markdown,text/csv', hidden: true });
  const attBox = el('div', { hidden: true });
  const sendBtn = el('button', { type: 'button', class: 'ib send', 'aria-label': 'Kirim', title: 'Kirim', html: ICON.send, disabled: true });
  const modeBtns = { ringkas: el('button', { type: 'button' }, 'Ringkas'), mendalam: el('button', { type: 'button' }, 'Mendalam') };
  const title = el('div', { class: 'ask-title' }, 'REFA');
  const exportBtn = ibtn('down', 'Ekspor percakapan', () => doExport());
  const resetBtn = ibtn('reset', 'Pulihkan ukuran', () => resetRect());
  const maxBtn = ibtn('max', 'Perbesar', () => toggleMax());
  const head = el('div', { class: 'ask-head' }, el('img', { class: 'ask-av', src: REFA, alt: '' }), title,
    ibtn('list', 'Daftar percakapan', () => toggleList()), ibtn('plus', 'Percakapan baru', () => newThread()), exportBtn,
    el('span', { class: 'hsep' }), resetBtn, ibtn('min', 'Kecilkan ke tombol REFA', () => minimize()), maxBtn, ibtn('x', 'Tutup dan mulai baru', () => closePanel(), 'hb close'));
  const hero = el('div', { class: 'ask-hero', 'aria-hidden': 'true' });
  const wrap = el('div', { class: 'ask-msgwrap' }, hero, msgs, downBtn);
  const body = el('div', { class: 'ask-body' }, wrap, list,
    el('div', { class: 'ask-foot' }, el('div', { class: 'ask-seg', role: 'group', 'aria-label': 'Mode jawaban' }, modeBtns.ringkas, modeBtns.mendalam), attBox,
      el('div', { class: 'ask-in' }, el('button', { type: 'button', class: 'ib', 'aria-label': 'Lampirkan berkas', title: 'Lampirkan .txt, .md, atau .csv (maks 5 MB)', html: ICON.clip, onclick: () => file.click() }), input, sendBtn)));
  const handles = HANDLES.map(h => el('div', { class: 'ask-rz', 'data-h': h }));
  const panel = el('div', { id: 'askPanel', role: 'dialog', 'aria-label': 'REFA', hidden: true }, head, body, status, file, ...handles);
  const fab = el('button', { id: 'askBtn', type: 'button', 'aria-label': 'Buka REFA (dapat diseret)', html: '<img src="' + REFA + '" alt=""><i class="dot"></i>', onclick: e => { if (fabMoved) { e.preventDefault(); fabMoved = false; return; } openPanel(); } });
  document.body.append(fab, panel);

  // ---------- Tombol REFA dapat diseret ke mana saja; posisinya diingat ----------
  const FAB_KEY = 'redco-refa-pos';
  let fabMoved = false;
  const fabClamp = (x, y) => {
    const w = fab.offsetWidth || 62, h = fab.offsetHeight || 62, m = 8;
    return [Math.min(Math.max(m, x), innerWidth - w - m), Math.min(Math.max(m, y), innerHeight - h - m)];
  };
  const fabPlace = (x, y) => { [x, y] = fabClamp(x, y); Object.assign(fab.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' }); return [x, y]; };
  try { const p = JSON.parse(localStorage.getItem(FAB_KEY)); if (p && Number.isFinite(p.fx) && Number.isFinite(p.fy)) requestAnimationFrame(() => fabPlace(p.fx * innerWidth, p.fy * innerHeight)); } catch { /* abaikan */ }
  fab.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const r = fab.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
    let drag = false;
    const move = ev => {
      if (!drag && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      if (!drag) { drag = true; fab.classList.add('drag'); try { fab.setPointerCapture(e.pointerId); } catch { /* abaikan */ } }
      ev.preventDefault(); fabPlace(ev.clientX - dx, ev.clientY - dy);
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (!drag) return;
      fab.classList.remove('drag'); fabMoved = true; setTimeout(() => { fabMoved = false; }, 0);
      const r2 = fab.getBoundingClientRect();
      try { localStorage.setItem(FAB_KEY, JSON.stringify({ fx: r2.left / innerWidth, fy: r2.top / innerHeight })); } catch { /* penuh */ }
    };
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  addEventListener('resize', () => { if (fab.style.left) { const r = fab.getBoundingClientRect(); fabPlace(r.left, r.top); } });

  // ---------- Jendela: minimize, maximize/restore, seret, ubah ukuran ----------
  const isPhone = () => window.matchMedia('(max-width:640px)').matches;
  const vp = () => ({ w: innerWidth, h: innerHeight });
  const same = (a, b) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < 2);
  function loadRect() {
    try { const r = JSON.parse(localStorage.getItem(RECT_KEY)); if (r && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(r[k]))) return r; } catch { /* abaikan */ }
    return null;
  }
  const saveRect = () => { try { localStorage.setItem(RECT_KEY, JSON.stringify(S.rect)); } catch { /* penuh */ } };
  function apply(r) { Object.assign(panel.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px', right: 'auto', bottom: 'auto' }); }
  function place() {
    if (isPhone()) { for (const k of ['left', 'top', 'width', 'height', 'right', 'bottom']) panel.style[k] = ''; return; }
    S.rect = clampRect(S.rect || loadRect() || defaultRect(vp()), vp(), MINSZ);
    apply(S.win === 'max' ? maximizeRect(vp(), 12) : S.rect);
  }
  function syncFab() {
    const attn = !S.open && (S.busy || S.pending > 0);
    fab.classList.toggle('attn', attn);
    fab.title = attn ? (S.pending > 0 ? 'Menunggu persetujuan Anda' : 'REFA sedang menjawab') : 'REFA';
  }
  function layout() {
    panel.hidden = !S.open; fab.hidden = S.open;
    panel.classList.toggle('max', S.win === 'max');
    const mx = S.win === 'max';
    maxBtn.innerHTML = mx ? ICON.restore : ICON.max;
    maxBtn.setAttribute('aria-label', mx ? 'Pulihkan' : 'Perbesar'); maxBtn.title = mx ? 'Pulihkan ke ukuran sebelumnya' : 'Perbesar';
    if (S.open) {
      place();
      resetBtn.hidden = isPhone() || mx || !S.rect || same(S.rect, defaultRect(vp()));
    }
    syncFab();
  }
  function openPanel() { S.open = true; layout(); input.focus(); }
  function minimize() { S.open = false; layout(); fab.focus(); }
  function closePanel() {
    if (S.busy) S.abort?.abort();
    S.open = false; resetThread(); layout(); fab.focus();
  }
  function toggleMax() { S.win = S.win === 'max' ? 'normal' : 'max'; layout(); }
  function resetRect() { S.rect = defaultRect(vp()); S.win = 'normal'; saveRect(); layout(); }
  addEventListener('resize', () => { if (S.open) layout(); });

  head.addEventListener('dblclick', e => { if (!isPhone() && !e.target.closest('button')) toggleMax(); });
  let drag = null;
  head.addEventListener('pointerdown', e => {
    if (isPhone() || S.win === 'max' || e.button > 0 || e.target.closest('button')) return;
    drag = { dx: e.clientX - S.rect.x, dy: e.clientY - S.rect.y };
    head.setPointerCapture(e.pointerId); head.classList.add('drag');
  });
  head.addEventListener('pointermove', e => {
    if (!drag) return;
    S.rect = clampRect({ ...S.rect, x: e.clientX - drag.dx, y: e.clientY - drag.dy }, vp(), MINSZ); apply(S.rect);
  });
  const endDrag = () => { if (drag) { saveRect(); layout(); } drag = null; head.classList.remove('drag'); };
  head.addEventListener('pointerup', endDrag); head.addEventListener('pointercancel', endDrag);

  let rz = null;
  for (const z of handles) {
    z.addEventListener('pointerdown', e => {
      if (isPhone() || S.win === 'max' || e.button > 0) return;
      e.preventDefault(); z.setPointerCapture(e.pointerId);
      rz = { h: z.dataset.h, x0: e.clientX, y0: e.clientY, r: { ...S.rect } };
    });
    z.addEventListener('pointermove', e => {
      if (!rz) return;
      S.rect = resizeRect(rz.r, rz.h, e.clientX - rz.x0, e.clientY - rz.y0, vp(), MINSZ); apply(S.rect);
    });
    const end = () => { if (rz) { saveRect(); layout(); } rz = null; };
    z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end);
    if (z.dataset.h.length === 2) z.addEventListener('dblclick', () => resetRect());
  }

  // ---------- Pesan ----------
  const nearBottom = () => msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 60;
  msgs.addEventListener('scroll', () => { S.stick = nearBottom(); downBtn.hidden = S.stick; });
  const scroll = (force = false) => { if (force || S.stick) { msgs.scrollTop = msgs.scrollHeight; S.stick = true; downBtn.hidden = true; } };
  downBtn.addEventListener('click', () => scroll(true));
  const typing = () => el('span', { class: 'ask-typing', role: 'img', 'aria-label': 'REFA sedang mengetik' }, el('i'), el('i'), el('i'));
  const updateSend = () => { sendBtn.disabled = !S.busy && !input.value.trim() && !S.attach; };

  function renderMsgs() {
    msgs.textContent = '';
    exportBtn.disabled = !S.messages.length;
    wrap.classList.toggle('empty', !S.messages.length && !S.busy);
    if (!S.messages.length && !S.busy) {
      const sug = el('div', { class: 'sug' });
      for (const t of ['Buka halaman profil', 'Jelaskan enam pilar REDCO', 'Gambarkan alur pengisian survei']) sug.append(el('button', { type: 'button', class: 'ask-pill', onclick: () => { if (!S.busy) send(t); } }, t));
      msgs.append(el('div', { class: 'ask-empty' }, el('h3', {}, 'Tanya apa saja'), el('div', { class: 'desc' }, 'Cara memakai aplikasi, arti angka, data agregat, atau minta dibukakan halaman.'), sug));
    }
    for (const m of S.messages) {
      if (m.role === 'user') msgs.append(el('div', { class: 'ask-u' }, m.content));
      else if (m.role === 'assistant') {
        if (m.content) {
          const a = el('div', { class: 'ask-a' }); renderMarkdown(a, stripReasoning(m.content));
          msgs.append(el('div', { class: 'ask-ma' }, a, el('div', { class: 'ask-act' }, el('button', { type: 'button', class: 'ask-btn ghost sm', title: 'Salin jawaban', html: ICON.copy + '<span>Salin</span>', onclick: e => salin(stripReasoning(m.content), e.currentTarget) }))));
        }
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
  function showError(err, canRetry = true, resume = false) {
    const box = el('div', { class: 'ask-err', role: 'alert' }, el('div', {}, el('b', {}, 'Gagal: '), err.message || err.code), el('div', { style: 'opacity:.75;font-size:12px' }, 'Kode: ' + err.code + (err.reset ? ' · reset ' + err.reset : '')));
    if (canRetry) box.append(el('div', { class: 'ask-acts' }, el('button', { type: 'button', class: 'ask-btn', onclick: () => send('', resume ? { resume: true } : { retry: true }) }, resume ? 'Lanjutkan' : 'Coba lagi')));
    if (canRetry && resume) box.append(el('div', { style: 'opacity:.75;font-size:12px;margin-top:6px' }, 'Langkah yang sudah dijalankan tidak diulang.'));
    msgs.append(box); scroll(true);
  }
  function showKosong(adaTool) {
    const box = el('div', { class: 'ask-err', role: 'alert' },
      el('div', {}, el('b', {}, 'REFA belum memberi jawaban teks. '), adaTool ? 'Langkah di atas sudah dijalankan; yang kurang hanya penjelasannya.' : 'Model hanya berpikir tanpa menulis jawaban.'),
      el('div', { class: 'ask-acts' }, el('button', { type: 'button', class: 'ask-btn', onclick: () => send('', { resume: true }) }, 'Minta jawaban lagi')));
    msgs.append(box); scroll(true);
  }
  function setBusy(b) {
    S.busy = b; sendBtn.innerHTML = b ? ICON.stop : ICON.send; sendBtn.setAttribute('aria-label', b ? 'Hentikan' : 'Kirim'); sendBtn.title = b ? 'Hentikan' : 'Kirim';
    status.textContent = b ? 'REFA sedang menjawab' : 'Jawaban selesai'; updateSend(); syncFab();
  }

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
      const fin = v => { box?.remove(); signal?.removeEventListener('abort', batal); S.pending--; syncFab(); resolve(v); };
      const batal = () => fin(false);
      box = el('div', {class: 'ask-card', role: 'alertdialog', 'aria-label': 'Konfirmasi perubahan'},
        el('div', {class: 't'}, 'REFA mengusulkan perubahan'),
        el('div', {class: 'd'}, teks),
        el('div', {class: 'ask-acts'}, el('button', {type: 'button', class: 'ask-btn pri ask-yes', onclick: () => fin(true)}, 'Setujui'), el('button', {type: 'button', class: 'ask-btn', onclick: () => fin(false)}, 'Batal')));
      signal?.addEventListener('abort', batal);
      S.pending++; syncFab();
      msgs.append(box); scroll(true); box.querySelector('.ask-yes').focus({ preventScroll: true });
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

  async function send(raw, opsi = {}) {
    if (S.busy) { S.abort?.abort(); return; }
    try { await giliran(raw, opsi); }
    catch (x) { S.live = null; setBusy(false); renderMsgs(); showError({ code: 'galat_klien', message: 'Terjadi kesalahan di browser: ' + (x?.message || x) }, false); }
  }
  async function giliran(raw, { retry = false, resume = false } = {}) {
    if (resume) {
      if (!S.threadId) return;
    } else if (!retry) {
      const q = (raw || '').trim();
      if (!q && !S.attach) return;
      if (!S.threadId) { const judul = (q || S.attach.name).slice(0, 40); S.threadId = await store.create(judul, S.mode); title.textContent = judul; }
      const pertanyaan = q || 'Tolong baca lampiran ini.';
      const user = { role: 'user', content: pertanyaan + (S.attach ? `\n\n[Lampiran: ${S.attach.name}${S.attach.note ? ' — ' + S.attach.note : ''}]` : '') };
      await store.append(S.threadId, user); S.messages.push(user);
      S.override = S.attach ? { index: S.messages.length - 1, content: pertanyaan + '\n\n' + S.attach.text } : null;
      S.attach = null; input.value = ''; input.style.height = ''; drawAttach(); S.stick = true;
    } else {
      await store.removeLastAssistant(S.threadId);
      S.messages = await store.loadMessages(S.threadId);
    }
    S.abort = new AbortController(); setBusy(true);
    const tid = S.threadId;
    S.live = el('div', { class: 'ask-a' }, typing()); let teks = '';
    renderMsgs();
    // Bila lama tanpa teks, beri tahu pengguna bahwa Hentikan tersedia (menghilang sendiri saat teks pertama tampil).
    const lambat = setTimeout(() => { if (S.live && !teks) S.live.append(el('div', { class: 'ask-slow' }, 'Masih memproses… tekan Hentikan bila terlalu lama.')); }, 25000);
    const kirim = S.messages.map((m, i) => (S.override && i === S.override.index ? { ...m, content: S.override.content } : m));
    const hasil = await runTurn({
      mode: S.mode, messages: trimHistory(kirim),
      post: async (m, mode) => fetch(workerUrl.replace(/\/$/, '') + '/chat', { method: 'POST', signal: S.abort.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await session.getIdToken() }, body: JSON.stringify({ mode, messages: m }) }),
      handleClientTool: async e => {
        try { return await handleClientTool(e); }
        catch (x) { const m = x?.message || String(x); msgs.append(el('div', {class: 'ask-err', role: 'alert'}, el('b', {}, 'Alat ' + e.name + ' gagal: '), m)); scroll(); throw x; }
      },
      onEvent: e => {
        if (e.type === 'reset') { teks = ''; if (S.live) { S.live.textContent = ''; S.live.append(typing()); } return; }
        teks += e.delta; if (S.live) { renderMarkdown(S.live, stripReasoning(teks)); scroll(); }
      }
    });
    clearTimeout(lambat);
    const dihentikan = S.abort.signal.aborted;
    S.live = null; setBusy(false);
    // Pesan sah yang sudah terkumpul (termasuk hasil aksi tulis yang sudah dijalankan) selalu disimpan, walau giliran gagal.
    const sudah = hasil.produced || [], aktif = S.threadId === tid;
    for (const m of sudah) { await store.append(tid, m); if (aktif) S.messages.push(m); }
    if (!aktif) return; // panel ditutup atau percakapan diganti selagi menjawab
    renderMsgs();
    if (hasil.ok && !hasil.kosong) return;
    if (hasil.ok) showKosong(sudah.some(m => m.role === 'tool'));
    else if (dihentikan) msgs.append(el('div', { class: 'ask-chip' }, 'Dihentikan.'));
    else showError(hasil.error, true, sudah.length > 0);
  }

  function drawAttach() {
    attBox.hidden = !S.attach; attBox.textContent = '';
    if (S.attach) attBox.append(el('div', { class: 'ask-att' }, el('span', { style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, S.attach.name + (S.attach.note ? ' — ' + S.attach.note : '')), el('button', { type: 'button', 'aria-label': 'Buang lampiran', title: 'Buang lampiran', html: ICON.x, onclick: () => { S.attach = null; drawAttach(); } })));
    updateSend();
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
    const t = (await store.list()).find(x => x.id === id); title.textContent = t?.judul || 'REFA';
    S.view = 'chat'; syncView(); renderMsgs();
  }
  function resetThread() { if (S.busy) S.abort?.abort(); S.threadId = null; S.messages = []; S.override = null; S.attach = null; S.live = null; input.value = ''; input.style.height = ''; drawAttach(); title.textContent = 'REFA'; S.view = 'chat'; syncView(); renderMsgs(); }
  function newThread() { resetThread(); input.focus(); }
  function syncView() { msgs.parentElement.hidden = S.view !== 'chat'; list.hidden = S.view !== 'list'; body.querySelector('.ask-foot').hidden = S.view !== 'chat'; }
  async function toggleList() {
    if (S.view === 'list') { S.view = 'chat'; syncView(); return; }
    S.view = 'list'; syncView(); list.textContent = 'Memuat...';
    let th; try { th = await store.list(); } catch (e) { list.textContent = 'Riwayat tidak dapat dimuat.'; return; }
    list.textContent = '';
    list.append(el('button', { type: 'button', class: 'ask-btn ask-newrow', onclick: newThread }, '+ Percakapan baru'));
    if (!th.length) list.append(el('div', { class: 'ask-chip' }, 'Belum ada percakapan.'));
    for (const t of th) {
      const del = el('button', { type: 'button', class: 'ask-btn ghost sm', 'aria-label': 'Hapus percakapan' }, 'Hapus');
      let armed = false;
      del.addEventListener('click', async e => {
        e.stopPropagation();
        if (!armed) { armed = true; del.textContent = 'Yakin?'; setTimeout(() => { armed = false; del.textContent = 'Hapus'; }, 3000); return; }
        await store.remove(t.id);
        if (S.threadId === t.id) { S.threadId = null; S.messages = []; S.override = null; title.textContent = 'REFA'; renderMsgs(); }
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
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; updateSend(); });
  panel.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    e.preventDefault(); e.stopPropagation();
    if (S.view === 'list') toggleList(); else minimize();
  });
  syncMode(); syncView(); renderMsgs(); updateSend(); layout();
  return { open: () => openPanel() };
}
