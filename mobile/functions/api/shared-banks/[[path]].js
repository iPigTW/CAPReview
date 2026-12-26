/**
 * Cloudflare Pages Function: shared question bank API.
 *
 * Routes (same-origin /api/shared-banks):
 *   GET    /api/shared-banks         list active public packs (optional Bearer marks `mine`)
 *   POST   /api/shared-banks         publish a pack (requires Firebase login; Bearer ID token)
 *   GET    /api/shared-banks/:id     fetch one active pack with questions
 *   PUT    /api/shared-banks/:id     update own pack (requires same Google account)
 *   DELETE /api/shared-banks/:id     delete own pack (requires same Google account)
 *
 * Viewing and importing are public. Uploading, updating and deleting require a
 * valid Firebase ID token; ownership is tied to the account uid, so users can
 * manage their uploads from any device after signing in with the same Google
 * account. Admin moderation lives in /api/admin/shared-banks.
 */
import { verifyFirebaseToken } from '../../_lib/auth.js';

export const KV_PREFIX = 'bank:';
const MAX_BODY_BYTES = 300 * 1024;
const MAX_QUESTIONS = 100;
const SUBJECT_IDS = new Set([
  'chinese',
  'english',
  'math',
  'history',
  'geography',
  'civics',
  'biology',
  'physicochem',
  'geoscience',
]);

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      ...extraHeaders,
    },
  });
}

export function fail(message, status = 400) {
  return json({ error: message }, status);
}

export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

function cleanQuestion(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const subjectId = typeof raw.subjectId === 'string' ? raw.subjectId : '';
  const question = cleanText(raw.question, 1500);
  const explanation = cleanText(raw.explanation, 1200);
  const topic = cleanText(raw.topic, 120);
  if (!SUBJECT_IDS.has(subjectId) || !question) return null;
  if (!Array.isArray(raw.options) || raw.options.length !== 4) return null;
  const options = raw.options.map((o) => cleanText(o, 300));
  if (options.some((o) => !o)) return null;
  const answer = raw.answer;
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  return { subjectId, topic, question, options, answer, explanation };
}

/** Validate and normalise a publish payload. Returns { pack } or { error }. */
export function validateDraft(raw, fallbackAuthor = '匿名同學') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: '題庫格式不正確' };
  const title = cleanText(raw.title, 60);
  if (!title) return { error: '請填寫題庫名稱' };
  if (typeof raw.title === 'string' && raw.title.trim().length > 60) return { error: '題庫名稱最多 60 字' };
  const rawAuthor = cleanText(raw.author, 30);
  if (typeof raw.author === 'string' && raw.author.trim().length > 30) return { error: '作者名稱最多 30 字' };
  const author = rawAuthor || cleanText(fallbackAuthor, 30) || '匿名同學';
  const description = cleanText(raw.description, 300);
  if (typeof raw.description === 'string' && raw.description.trim().length > 300) return { error: '題庫說明最多 300 字' };
  if (!Array.isArray(raw.questions) || raw.questions.length < 1) return { error: '題庫至少需要 1 道題目' };
  if (raw.questions.length > MAX_QUESTIONS) return { error: `題庫最多分享 ${MAX_QUESTIONS} 道題目` };
  const questions = [];
  for (const q of raw.questions) {
    const cleaned = cleanQuestion(q);
    if (!cleaned) return { error: '題目格式不正確（需含科目、題幹、四個選項與 0–3 正解）' };
    questions.push(cleaned);
  }
  const subjectIds = [...new Set(questions.map((q) => q.subjectId))];
  return { pack: { title, description, author, subjectIds, questions } };
}

export function publicSummary(pack) {
  return {
    id: pack.id,
    title: pack.title,
    description: pack.description,
    author: pack.author,
    questionCount: pack.questionCount,
    subjectIds: pack.subjectIds,
    createdAt: pack.createdAt,
    updatedAt: pack.updatedAt,
  };
}

export function publicPack(pack) {
  return { ...publicSummary(pack), questions: pack.questions };
}

export function adminSummary(pack) {
  return {
    ...publicSummary(pack),
    ownerUid: pack.ownerUid || '',
    ownerEmail: pack.ownerEmail || '',
    ownerName: pack.ownerName || '',
    status: pack.status === 'hidden' ? 'hidden' : 'active',
  };
}

/** KV metadata: small enough for KV's 1024-byte metadata limit. */
export function metadataFor(pack) {
  return {
    ...publicSummary(pack),
    description: String(pack.description || '').slice(0, 90),
    ownerUid: pack.ownerUid || '',
    status: pack.status === 'hidden' ? 'hidden' : 'active',
  };
}

export function summaryFromMetadata(id, meta) {
  return {
    id,
    title: typeof meta.title === 'string' ? meta.title : '',
    description: typeof meta.description === 'string' ? meta.description : '',
    author: typeof meta.author === 'string' ? meta.author : '匿名同學',
    questionCount: Number(meta.questionCount) || 0,
    subjectIds: Array.isArray(meta.subjectIds) ? meta.subjectIds.filter((s) => typeof s === 'string') : [],
    createdAt: Number(meta.createdAt) || 0,
    updatedAt: Number(meta.updatedAt) || 0,
  };
}

export async function readKvPack(env, id) {
  if (!/^[a-f0-9]{16,32}$/.test(id)) return null;
  const raw = await env.SHARED_BANKS.get(KV_PREFIX + id);
  if (!raw) return null;
  try {
    const pack = JSON.parse(raw);
    if (!pack || typeof pack !== 'object' || pack.id !== id) return null;
    return pack;
  } catch {
    return null;
  }
}

async function readJsonBody(request) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY_BYTES) return { error: '題庫內容過大（上限約 300 KB）', status: 413 };
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { error: '題庫內容過大（上限約 300 KB）', status: 413 };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: '請求內容不是有效 JSON' };
  }
}

async function newPackId(env) {
  for (let i = 0; i < 5; i++) {
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    if (!(await env.SHARED_BANKS.get(KV_PREFIX + id))) return id;
  }
  return crypto.randomUUID().replace(/-/g, '').slice(0, 24);
}

async function handleList(request, env) {
  if (!env.SHARED_BANKS) return fail('共享題庫服務尚未設定完成', 503);
  let uid = '';
  if (request.headers.get('Authorization')) {
    const auth = await verifyFirebaseToken(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    uid = auth.uid;
  }
  const listed = await env.SHARED_BANKS.list({ prefix: KV_PREFIX, limit: 200 });
  const items = [];
  for (const key of listed.keys || []) {
    const meta = key.metadata;
    if (!meta || meta.status === 'hidden') continue;
    const id = String(key.name).slice(KV_PREFIX.length);
    items.push({ ...summaryFromMetadata(id, meta), mine: !!uid && meta.ownerUid === uid });
  }
  items.sort((a, b) => b.updatedAt - a.updatedAt);
  return json({ banks: items.slice(0, 80), total: items.length });
}

async function handleCreate(request, env) {
  if (!env.SHARED_BANKS) return fail('共享題庫服務尚未設定完成', 503);
  const auth = await verifyFirebaseToken(request, env);
  if (auth.error) return fail(auth.error, auth.status);
  const parsed = await readJsonBody(request);
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const validated = validateDraft(parsed.body, auth.name);
  if (validated.error) return fail(validated.error, 400);
  const now = Date.now();
  const id = await newPackId(env);
  const summary = {
    id,
    ...validated.pack,
    questionCount: validated.pack.questions.length,
    createdAt: now,
    updatedAt: now,
  };
  const stored = {
    ...summary,
    ownerUid: auth.uid,
    ownerEmail: auth.email,
    ownerName: auth.name,
    status: 'active',
  };
  await env.SHARED_BANKS.put(KV_PREFIX + id, JSON.stringify(stored), { metadata: metadataFor(stored) });
  return json({ bank: { ...publicSummary(summary), mine: true } }, 201);
}

async function handleGet(env, id) {
  if (!env.SHARED_BANKS) return fail('共享題庫服務尚未設定完成', 503);
  const pack = await readKvPack(env, id);
  if (!pack || pack.status === 'hidden') return fail('找不到這份共享題庫', 404);
  return json({ bank: publicPack(pack) });
}

async function handleUpdate(request, env, id) {
  if (!env.SHARED_BANKS) return fail('共享題庫服務尚未設定完成', 503);
  const auth = await verifyFirebaseToken(request, env);
  if (auth.error) return fail(auth.error, auth.status);
  const pack = await readKvPack(env, id);
  if (!pack) return fail('找不到這份共享題庫', 404);
  if (!pack.ownerUid || pack.ownerUid !== auth.uid) {
    return fail('只能修改自己帳號上傳的題庫', 403);
  }
  const parsed = await readJsonBody(request);
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const validated = validateDraft(parsed.body, auth.name);
  if (validated.error) return fail(validated.error, 400);
  const now = Date.now();
  const updated = {
    ...pack,
    ...validated.pack,
    questionCount: validated.pack.questions.length,
    createdAt: Number(pack.createdAt) || now,
    updatedAt: now,
    ownerUid: pack.ownerUid,
    ownerEmail: auth.email || pack.ownerEmail || '',
    ownerName: auth.name || pack.ownerName || '',
    status: pack.status === 'hidden' ? 'hidden' : 'active',
  };
  await env.SHARED_BANKS.put(KV_PREFIX + id, JSON.stringify(updated), { metadata: metadataFor(updated) });
  return json({ bank: { ...publicSummary(updated), mine: true } });
}

async function handleDelete(request, env, id) {
  if (!env.SHARED_BANKS) return fail('共享題庫服務尚未設定完成', 503);
  const auth = await verifyFirebaseToken(request, env);
  if (auth.error) return fail(auth.error, auth.status);
  const pack = await readKvPack(env, id);
  if (!pack) return fail('找不到這份共享題庫', 404);
  if (!pack.ownerUid || pack.ownerUid !== auth.uid) {
    return fail('只能刪除自己帳號上傳的題庫', 403);
  }
  await env.SHARED_BANKS.delete(KV_PREFIX + id);
  return json({ ok: true });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const tail = url.pathname.replace(/^\/api\/shared-banks\/?/, '').replace(/\/+$/, '');
  const id = tail && !tail.includes('/') ? decodeURIComponent(tail) : '';

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  try {
    if (!id) {
      if (request.method === 'GET') return await handleList(request, env);
      if (request.method === 'POST') return await handleCreate(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (request.method === 'GET') return await handleGet(env, id);
    if (request.method === 'PUT') return await handleUpdate(request, env, id);
    if (request.method === 'DELETE') return await handleDelete(request, env, id);
    return fail('不支援的請求方法', 405);
  } catch (err) {
    return fail(`共享題庫服務暫時無法使用：${err instanceof Error ? err.message : '未知錯誤'}`, 500);
  }
}
