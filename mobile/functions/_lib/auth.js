/**
 * Shared auth helpers for Cloudflare Pages Functions (Web Crypto only).
 *
 * - verifyFirebaseToken(): verifies a Firebase Auth ID token (RS256 JWT)
 *   against Google's Secure Token service JWKS, audience/issuer/expiry.
 * - isAdminUser(): checks the verified Firebase account against admin emails /
 *   UIDs stored in Cloudflare KV (`admin:emails`, `admin:uids`).
 * - isAdminKey(): constant-time comparison against the ADMIN_KEY secret.
 */

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const KEY_CACHE_MS = 60 * 60 * 1000;

let keyCache = { at: 0, keys: [] };

export function clearAuthCaches() {
  keyCache = { at: 0, keys: [] };
}

function base64UrlToBytes(part) {
  const b64 = String(part).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJsonPart(part) {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));
}

async function googleKeys(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && keyCache.keys.length && now - keyCache.at < KEY_CACHE_MS) {
    return keyCache.keys;
  }
  const res = await fetch(JWKS_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('JWKS fetch failed');
  const data = await res.json();
  if (!data || !Array.isArray(data.keys) || !data.keys.length) throw new Error('JWKS empty');
  keyCache = { at: now, keys: data.keys };
  return data.keys;
}

/**
 * Verify the request's `Authorization: Bearer <Firebase ID token>` header.
 * Returns `{ uid, email, name }` on success or `{ error, status: 401 }`.
 */
export async function verifyFirebaseToken(request, env) {
  const header = request.headers.get('Authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return { error: '請先登入 Google 帳號', status: 401 };
  const token = match[1].trim();
  const projectId = (env && env.FIREBASE_PROJECT_ID) || 'capreview-8f179';
  try {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('malformed');
    const head = decodeJsonPart(parts[0]);
    const payload = decodeJsonPart(parts[1]);
    if (!head || head.alg !== 'RS256' || typeof head.kid !== 'string' || !head.kid) throw new Error('alg');
    const now = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) throw new Error('aud');
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('iss');
    if (typeof payload.exp !== 'number' || payload.exp <= now) throw new Error('exp');
    if (typeof payload.iat !== 'number' || payload.iat > now + 300) throw new Error('iat');
    const uid = typeof payload.sub === 'string' && payload.sub ? payload.sub : payload.user_id;
    if (typeof uid !== 'string' || !uid) throw new Error('sub');

    let jwk = (await googleKeys()).find((k) => k.kid === head.kid);
    if (!jwk) {
      jwk = (await googleKeys(true)).find((k) => k.kid === head.kid);
    }
    if (!jwk) throw new Error('kid');
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      base64UrlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) throw new Error('sig');
    return {
      uid,
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' ? payload.name : '',
      picture: typeof payload.picture === 'string' ? payload.picture : '',
    };
  } catch {
    return { error: '登入狀態已失效或無效，請重新登入 Google 帳號', status: 401 };
  }
}

export async function sha256Hex(input) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(input)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function constantTimeEqual(a, b) {
  const ha = await sha256Hex(a);
  const hb = await sha256Hex(b);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

/** True when the request carries the correct X-Admin-Key header. */
export async function isAdminKey(request, env) {
  const provided = (request.headers.get('X-Admin-Key') || '').trim();
  const expected = env && typeof env.ADMIN_KEY === 'string' ? env.ADMIN_KEY.trim() : '';
  if (!expected || !provided || provided.length > 256) return false;
  return constantTimeEqual(provided, expected);
}

/** Cloudflare KV keys (in the SHARED_BANKS namespace) holding admin accounts. */
export const ADMIN_EMAILS_KEY = 'admin:emails';
export const ADMIN_UIDS_KEY = 'admin:uids';

/**
 * Parse a KV list value: a JSON string array (`["a@example.com"]`) or a
 * comma/newline-separated string (`a@example.com, b@example.com`).
 */
function parseAdminList(raw) {
  if (raw == null) return [];
  const text = String(raw).trim();
  if (!text) return [];
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => typeof item === 'string');
      }
    } catch {
      // Fall through to comma/newline parsing.
    }
  }
  return text.split(/[,\n]+/);
}

function normalizeEmails(values) {
  return values.map((v) => v.trim().toLowerCase()).filter(Boolean);
}

function normalizeUids(values) {
  return values.map((v) => v.trim()).filter(Boolean);
}

/** Read admin emails / UIDs from Cloudflare KV (empty lists when unset). */
export async function getAdminConfig(env) {
  const kv = env && env.SHARED_BANKS;
  if (!kv || typeof kv.get !== 'function') return { emails: [], uids: [] };
  try {
    const [emailsRaw, uidsRaw] = await Promise.all([
      kv.get(ADMIN_EMAILS_KEY),
      kv.get(ADMIN_UIDS_KEY),
    ]);
    return {
      emails: normalizeEmails(parseAdminList(emailsRaw)),
      uids: normalizeUids(parseAdminList(uidsRaw)),
    };
  } catch {
    return { emails: [], uids: [] };
  }
}

/**
 * True when the verified Firebase user is an authorized admin account.
 * Admin emails and UIDs live in Cloudflare KV (`admin:emails` / `admin:uids`),
 * never hardcoded in source. Emails also require a verified Firebase email.
 */
export async function isAdminUser(user, env) {
  if (!user || typeof user.uid !== 'string' || !user.uid) return false;
  const { emails, uids } = await getAdminConfig(env);
  if (uids.includes(user.uid)) return true;
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  return user.emailVerified === true && !!email && emails.includes(email);
}
