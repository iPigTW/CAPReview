/**
 * Cloudflare Pages Function: admin moderation API for shared question banks.
 *
 * All routes require either:
 *   - A verified Firebase ID token (`Authorization: Bearer <token>`) belonging to
 *     an admin account stored in Cloudflare KV (`admin:emails` / `admin:uids`), or
 *   - The `X-Admin-Key` header matching the `ADMIN_KEY` secret (fallback):
 *   GET    /api/admin/shared-banks          list every pack (incl. hidden) + stats
 *   GET    /api/admin/shared-banks/:id      full pack with questions + owner meta
 *   PATCH  /api/admin/shared-banks/:id      { status: 'active' | 'hidden' }
 *   DELETE /api/admin/shared-banks/:id      delete any pack
 */
import { isAdminKey, isAdminUser, verifyFirebaseToken } from '../../../_lib/auth.js';
import {
  KV_PREFIX,
  adminSummary,
  fail,
  json,
  metadataFor,
  readKvPack,
} from '../../shared-banks/[[path]].js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Key, Authorization',
};

function adminPack(pack) {
  return { ...adminSummary(pack), questions: pack.questions || [] };
}

async function requireAdmin(request, env) {
  const authHeader = (request.headers.get('Authorization') || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    const auth = await verifyFirebaseToken(request, env);
    if ('error' in auth) return fail(auth.error, auth.status);
    if (!(await isAdminUser(auth, env))) return fail('此帳號沒有管理員權限', 403);
    return null;
  }
  if (!env.ADMIN_KEY) return fail('管理後台尚未設定管理員金鑰', 503);
  if (!(await isAdminKey(request, env))) return fail('管理員金鑰錯誤或未提供', 401);
  return null;
}

function parseStored(raw) {
  if (typeof raw !== 'string') return null;
  try {
    const pack = JSON.parse(raw);
    return pack && typeof pack === 'object' && typeof pack.id === 'string' ? pack : null;
  } catch {
    return null;
  }
}

async function handleList(env) {
  const listed = await env.SHARED_BANKS.list({ prefix: KV_PREFIX, limit: 500 });
  const raws = await Promise.all((listed.keys || []).map((k) => env.SHARED_BANKS.get(k.name)));
  const packs = raws.map(parseStored).filter(Boolean);
  packs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0) || String(a.id).localeCompare(String(b.id)));
  const banks = packs.map(adminSummary);
  const owners = new Set(packs.map((p) => p.ownerUid).filter(Boolean));
  const stats = {
    total: packs.length,
    active: packs.filter((p) => p.status !== 'hidden').length,
    hidden: packs.filter((p) => p.status === 'hidden').length,
    totalQuestions: packs.reduce((n, p) => n + (Number(p.questionCount) || (p.questions || []).length || 0), 0),
    owners: owners.size,
  };
  return json({ banks, stats });
}

async function handleGet(env, id) {
  const pack = await readKvPack(env, id);
  if (!pack) return fail('找不到這份共享題庫', 404);
  return json({ bank: adminPack(pack) });
}

async function handlePatch(request, env, id) {
  const pack = await readKvPack(env, id);
  if (!pack) return fail('找不到這份共享題庫', 404);
  let body;
  try {
    body = await request.json();
  } catch {
    return fail('請求內容不是有效 JSON');
  }
  const status = body && body.status;
  if (status !== 'active' && status !== 'hidden') {
    return fail('狀態只能是 active 或 hidden', 400);
  }
  const updated = { ...pack, status, moderatedAt: Date.now() };
  await env.SHARED_BANKS.put(KV_PREFIX + id, JSON.stringify(updated), { metadata: metadataFor(updated) });
  return json({ bank: adminPack(updated) });
}

async function handleDelete(env, id) {
  const pack = await readKvPack(env, id);
  if (!pack) return fail('找不到這份共享題庫', 404);
  await env.SHARED_BANKS.delete(KV_PREFIX + id);
  return json({ ok: true });
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Max-Age': '86400' } });
  }
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  try {
    if (!env.SHARED_BANKS) return fail('共享題庫服務尚未設定完成', 503);
    const url = new URL(request.url);
    const tail = url.pathname.replace(/^\/api\/admin\/shared-banks\/?/, '').replace(/\/+$/, '');
    const id = tail && !tail.includes('/') ? decodeURIComponent(tail) : '';
    if (!id) {
      if (request.method === 'GET') return await handleList(env);
      return fail('不支援的請求方法', 405);
    }
    if (request.method === 'GET') return await handleGet(env, id);
    if (request.method === 'PATCH') return await handlePatch(request, env, id);
    if (request.method === 'DELETE') return await handleDelete(env, id);
    return fail('不支援的請求方法', 405);
  } catch (err) {
    return fail(`管理後台服務暫時無法使用：${err instanceof Error ? err.message : '未知錯誤'}`, 500);
  }
}
