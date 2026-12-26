/**
 * Cloudflare Pages Function: current user's admin status.
 *
 * GET /api/admin/me (Authorization: Bearer <Firebase ID token>)
 *   -> 200 { admin: boolean }
 *
 * Admin accounts are stored in Cloudflare KV (`admin:emails`, optional
 * `admin:uids`) in the SHARED_BANKS namespace; no admin email is hardcoded in
 * the app. Invalid/missing tokens return 401.
 */
import { isAdminUser, verifyFirebaseToken } from '../../_lib/auth.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS,
    },
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Max-Age': '86400' } });
  }
  if (request.method !== 'GET') return fail('不支援的請求方法', 405);
  const auth = await verifyFirebaseToken(request, env);
  if (auth.error) return fail(auth.error, auth.status);
  try {
    const admin = await isAdminUser(auth, env);
    return json({ admin });
  } catch {
    return fail('管理員身分驗證暫時無法使用，請稍後再試', 500);
  }
}
