// Verifikasi ID token Firebase (RS256) dan pemeriksaan peran peneliti.
export class AuthError extends Error {
  constructor(message, status = 401) { super(message); this.name = 'AuthError'; this.status = status; }
}

export const PROJECT_ID = 'redco-engagement-fit';
const JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let keyCache = { at: 0, jwks: null };
export async function fetchGoogleKeys(fetchFn = fetch, now = Date.now) {
  if (keyCache.jwks && now() - keyCache.at < 3600_000) return keyCache.jwks;
  const r = await fetchFn(JWK_URL);
  if (!r.ok) throw new AuthError('kunci verifikasi tidak dapat diambil', 503);
  keyCache = { at: now(), jwks: await r.json() };
  return keyCache.jwks;
}

const dec = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const parse = s => JSON.parse(new TextDecoder().decode(dec(s)));

export async function verifyIdToken(token, { projectId, fetchKeys, now }) {
  const bad = m => new AuthError(m, 401);
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) throw bad('token bukan JWT');
  let head, payload;
  try { head = parse(parts[0]); payload = parse(parts[1]); } catch { throw bad('token rusak'); }
  if (head.alg !== 'RS256' || !head.kid) throw bad('algoritma tidak didukung');
  const jwk = (await fetchKeys()).keys?.find(k => k.kid === head.kid);
  if (!jwk) throw bad('kunci tidak dikenal');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const okSig = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, dec(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!okSig) throw bad('tanda tangan tidak sah');
  if (payload.aud !== projectId) throw bad('aud salah');
  if (payload.iss !== 'https://securetoken.google.com/' + projectId) throw bad('iss salah');
  if (!(payload.exp > now() / 1000)) throw bad('token kedaluwarsa');
  if (!payload.sub) throw bad('tanpa subjek');
  if (!payload.email || payload.email_verified !== true) throw bad('email belum terverifikasi');
  return { uid: payload.sub, email: payload.email };
}

// Membaca admins/{email} dengan ID token pengguna sendiri, sehingga aturan Firestore tetap berlaku.
export async function isAdmin(email, idToken, fetchFn = fetch) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${encodeURIComponent(email.toLowerCase())}`;
  const r = await fetchFn(url, { headers: { authorization: 'Bearer ' + idToken } });
  return r.status === 200;
}
