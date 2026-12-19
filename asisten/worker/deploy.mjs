// Deploy Worker redco-asisten lewat API Cloudflare (paket gratis). Tanpa rahasia di berkas ini.
// Pakai:  CF_API_TOKEN=... LLM_API_KEY=... LLM_BASE_URL=... LLM_MODEL=... node asisten/worker/deploy.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const NAME = 'redco-asisten';
export const HOSTNAME = 'asisten.redco.biz.id';
export const ZONE = 'redco.biz.id';
export const MODULES = ['index.js', 'auth.js', 'chat.js', 'llm.js', 'quota.js', 'tools.js'];
export const ORIGINS = ['https://redco.biz.id', 'https://snifferisme.github.io'];

export function buildMetadata(env) {
  for (const k of ['LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL']) if (!env[k]) throw new Error(`${k} wajib diisi`);
  return {
    main_module: 'index.js',
    compatibility_date: '2025-06-01',
    bindings: [
      { type: 'durable_object_namespace', name: 'KUOTA', class_name: 'Kuota' },
      { type: 'plain_text', name: 'ALLOWED_ORIGINS', text: ORIGINS.join(',') },
      { type: 'plain_text', name: 'LLM_BASE_URL', text: env.LLM_BASE_URL },
      { type: 'plain_text', name: 'LLM_MODEL', text: env.LLM_MODEL },
      { type: 'secret_text', name: 'LLM_API_KEY', text: env.LLM_API_KEY }
    ],
    migrations: { new_tag: 'v1', new_sqlite_classes: ['Kuota'] }
  };
}

const API = 'https://api.cloudflare.com/client/v4';
async function cf(token, method, url, body, isForm = false) {
  const r = await fetch(API + url, { method, headers: { authorization: 'Bearer ' + token, ...(body && !isForm ? { 'content-type': 'application/json' } : {}) }, body: body ? (isForm ? body : JSON.stringify(body)) : undefined });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok && j.success !== false, j };
}
const galat = (langkah, h) => `${langkah}: HTTP ${h.status} ${JSON.stringify(h.j.errors ?? h.j)}`;

async function main() {
  const token = process.env.CF_API_TOKEN;
  if (!token) throw new Error('CF_API_TOKEN wajib diisi');
  const meta = buildMetadata(process.env);
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src');

  const z = await cf(token, 'GET', `/zones?name=${ZONE}`);
  if (!z.ok || !z.j.result?.[0]) throw new Error(galat('cari zona', z));
  const zoneId = z.j.result[0].id, acc = z.j.result[0].account.id;
  console.log('zona ditemukan:', ZONE);

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
  for (const m of MODULES) form.append(m, new Blob([await readFile(path.join(dir, m))], { type: 'application/javascript+module' }), m);
  const up = await cf(token, 'PUT', `/accounts/${acc}/workers/scripts/${NAME}`, form, true);
  if (!up.ok) throw new Error(galat('unggah Worker', up));
  console.log('Worker terunggah:', NAME);

  // Alamat: domain khusus pada zona sendiri (tidak butuh subdomain workers.dev).
  const dom = await cf(token, 'PUT', `/accounts/${acc}/workers/domains`, { hostname: HOSTNAME, service: NAME, zone_id: zoneId, environment: 'production' });
  if (!dom.ok) throw new Error(galat('pasang domain ' + HOSTNAME, dom));
  console.log('domain terpasang:', HOSTNAME);

  const url = 'https://' + HOSTNAME;
  await writeFile(path.join(dir, '..', '..', 'ALAMAT.txt'), url + '\n');
  for (let i = 0; i < 12; i++) {
    try { const h = await fetch(url + '/health'); if (h.ok) { console.log('health OK', await h.text()); return; } console.log('health menunggu, status', h.status); } catch (e) { console.log('health menunggu:', e.message); }
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error('health tidak menjawab dalam 60 detik');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch(e => { console.error('GAGAL', e.message); process.exit(1); });
