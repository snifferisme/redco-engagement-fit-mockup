// Pembuat token Firebase palsu untuk uji (kunci RSA dibuat sekali per proses).
const b64u = b => Buffer.from(b).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
export const PROJECT = 'redco-engagement-fit';
export const NOW = 1_800_000_000_000;
export async function jwks() {
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { keys: [{ ...jwk, kid: 'k1', alg: 'RS256', use: 'sig' }] };
}
export async function makeToken(over = {}, { kid = 'k1', tamper = false } = {}) {
  const payload = { iss: 'https://securetoken.google.com/' + PROJECT, aud: PROJECT, sub: 'uid-1', email: 'peneliti@example.com', email_verified: true, iat: NOW / 1000 - 10, exp: NOW / 1000 + 3000, ...over };
  const head = b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64u(JSON.stringify(payload));
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, Buffer.from(head + '.' + body))).toString('base64url');
  return head + '.' + (tamper ? b64u(JSON.stringify({ ...payload, email: 'x@evil.com' })) : body) + '.' + sig;
}
