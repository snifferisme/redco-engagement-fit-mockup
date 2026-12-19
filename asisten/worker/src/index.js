// Router Worker redco-asisten: /health, /chat, preflight CORS.
import { verifyIdToken, isAdmin, fetchGoogleKeys, AuthError, PROJECT_ID } from './auth.js';
import { createChat } from './chat.js';
import { Kuota } from './quota.js';

export { Kuota };

export function corsHeaders(origin, env) {
  const ok = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).includes(origin);
  return ok ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-max-age': '86400', vary: 'origin' } : {};
}

const json = (obj, status, cors) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...cors } });

export function createHandler(deps) {
  return async function handle(request, env, ctx) {
    const url = new URL(request.url), cors = corsHeaders(request.headers.get('origin') || '', env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/health' && request.method === 'GET') return json({ ok: true }, 200, cors);
    if (url.pathname !== '/chat' || request.method !== 'POST') return json({ code: 'tidak_ada', message: 'rute tidak ditemukan' }, 404, cors);

    const auth = request.headers.get('authorization') || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!token) return json({ code: 'tanpa_token', message: 'Masuk dengan Google terlebih dahulu.' }, 401, cors);
    let who;
    try { who = await deps.verifyIdToken(token); }
    catch (e) { return json({ code: 'token_tidak_sah', message: e instanceof AuthError ? e.message : 'token tidak sah' }, e?.status || 401, cors); }
    if (!(await deps.isAdmin(who.email, token))) return json({ code: 'bukan_peneliti', message: 'Asisten hanya untuk Owner dan Admin.' }, 403, cors);

    if (!deps.chat) return json({ code: 'belum_ada', message: 'chat belum tersedia' }, 501, cors);
    const res = await deps.chat(request, { who, token, env, ctx });
    const h = new Headers(res.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v);
    return new Response(res.body, { status: res.status, headers: h });
  };
}

const realDeps = {
  verifyIdToken: token => verifyIdToken(token, { projectId: PROJECT_ID, fetchKeys: () => fetchGoogleKeys(), now: Date.now }),
  isAdmin: (email, token) => isAdmin(email, token),
  chat: createChat()
};

export default { fetch: (request, env, ctx) => createHandler(realDeps)(request, env, ctx) };
