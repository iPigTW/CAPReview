/**
 * Cloudflare Pages Function: friends, custom name cards and study nudges.
 *
 * Routes (same-origin /api/friends): every endpoint requires a Firebase Auth
 * ID token in `Authorization: Bearer <token>` from a signed-in Google account.
 *
 *   GET    /api/friends                  overview: my card, friends, requests, nudges
 *   PUT    /api/friends/card             create/update my name card
 *   POST   /api/friends/requests         { code } add friend by friend code
 *   POST   /api/friends/requests/accept  { uid } accept an incoming request
 *   POST   /api/friends/requests/decline { uid } decline incoming / cancel outgoing
 *   DELETE /api/friends/:uid             remove a friend
 *   POST   /api/friends/nudges           { toUid, message } nudge a friend to study
 *   POST   /api/friends/nudges/read      { id? } mark one (or all) nudges read
 *
 * Storage reuses the existing KV binding (`SHARED_BANKS`) under the `friend:`
 * prefix. Friendship ownership is tied to the verified Firebase uid; emails
 * are never stored or returned by this API. Notifications are in-app only
 * (the receiver sees them on the Friends screen; no OS push).
 */
import { sha256Hex, verifyFirebaseToken } from '../../_lib/auth.js';

const PREFIX = 'friend:';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const UID_RE = /^[A-Za-z0-9_.-]{1,128}$/;
const NUDGE_ID_RE = /^\d{13}-[a-z0-9]{4,12}$/;
const MAX_BODY_BYTES = 8 * 1024;

export const MAX_FRIENDS = 100;
export const MAX_OUTGOING = 30;
export const MAX_INCOMING = 100;
export const MAX_NUDGES_KEPT = 30;
export const CARD_EMOJIS = ['📚', '✨', '🔥', '🌱', '🧠', '🎯', '🌙', '☕', '🐣', '🦊', '🐼', '🚀'];
export const CARD_THEMES = ['teal', 'gold', 'sunset', 'sky', 'plum'];

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export function fail(message, status = 400) {
  return json({ error: message }, status);
}

/** Strip control characters and trim/limit a string. */
export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

export function validUid(uid) {
  return typeof uid === 'string' && UID_RE.test(uid);
}

/** Raw uppercase letters/digits (dashes/spaces ignored). */
export function normalizeCode(value) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** Display form `XXXX-XXXX`. */
export function formatCode(code) {
  const raw = normalizeCode(code);
  return raw.length === CODE_LENGTH ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw;
}

function getKv(env) {
  return (env && (env.FRIENDS || env.SHARED_BANKS)) || null;
}

const cardKey = (uid) => `${PREFIX}card:${uid}`;
const codeKey = (code) => `${PREFIX}code:${code}`;
const edgeKey = (uid, other) => `${PREFIX}edge:${uid}:${other}`;
const reqOutKey = (from, to) => `${PREFIX}reqout:${from}:${to}`;
const reqInKey = (to, from) => `${PREFIX}reqin:${to}:${from}`;
const nudgePrefix = (uid) => `${PREFIX}nudge:${uid}:`;
const nudgeKey = (uid, id) => `${nudgePrefix(uid)}${id}`;
const edgePrefix = (uid) => `${PREFIX}edge:${uid}:`;
const reqOutPrefix = (uid) => `${PREFIX}reqout:${uid}:`;
const reqInPrefix = (uid) => `${PREFIX}reqin:${uid}:`;

function cardFromJson(raw, uid) {
  if (!raw) return null;
  let card;
  try {
    card = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!card || typeof card !== 'object' || Array.isArray(card) || card.uid !== uid) return null;
  const code = normalizeCode(card.code);
  return {
    uid,
    code: code.length === CODE_LENGTH ? code : '',
    displayName: cleanText(card.displayName, 20) || '同學',
    motto: cleanText(card.motto, 40),
    emoji: CARD_EMOJIS.includes(card.emoji) ? card.emoji : CARD_EMOJIS[0],
    theme: CARD_THEMES.includes(card.theme) ? card.theme : CARD_THEMES[0],
    createdAt: Number(card.createdAt) || 0,
    updatedAt: Number(card.updatedAt) || 0,
  };
}

export function publicCard(card) {
  return {
    uid: card.uid,
    code: formatCode(card.code),
    displayName: card.displayName,
    motto: card.motto || '',
    emoji: CARD_EMOJIS.includes(card.emoji) ? card.emoji : CARD_EMOJIS[0],
    theme: CARD_THEMES.includes(card.theme) ? card.theme : CARD_THEMES[0],
    createdAt: Number(card.createdAt) || 0,
    updatedAt: Number(card.updatedAt) || 0,
  };
}

/** Deterministic friend code per (uid, salt) so concurrent first visits agree. */
async function deriveCode(uid, salt) {
  const hash = await sha256Hex(`capreview-friend-code:${uid}:${salt}`);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_ALPHABET[parseInt(hash.slice(i * 2, i * 2 + 2), 16) % CODE_ALPHABET.length];
  }
  return out;
}

async function readCard(kv, uid) {
  if (!validUid(uid)) return null;
  const card = cardFromJson(await kv.get(cardKey(uid)), uid);
  return card && card.code ? card : null;
}

function defaultDisplayName(auth) {
  const fromName = cleanText(auth && auth.name, 20);
  if (fromName) return fromName;
  const email = auth && typeof auth.email === 'string' ? auth.email : '';
  const local = cleanText(email.split('@')[0], 20);
  return local || '同學';
}

async function ensureCard(kv, auth) {
  const uid = auth.uid;
  let card = cardFromJson(await kv.get(cardKey(uid)), uid);
  if (card && card.code) {
    // Repair a missing code index (partial legacy write); deterministic code makes this idempotent.
    if (!(await kv.get(codeKey(card.code)))) await kv.put(codeKey(card.code), uid);
    return card;
  }
  const now = Date.now();
  if (!card) {
    card = {
      uid,
      code: '',
      displayName: defaultDisplayName(auth),
      motto: '',
      emoji: CARD_EMOJIS[0],
      theme: CARD_THEMES[0],
      createdAt: now,
      updatedAt: now,
    };
  }
  let code = '';
  for (let salt = 0; salt < 16; salt++) {
    const candidate = await deriveCode(uid, salt);
    const owner = await kv.get(codeKey(candidate));
    if (!owner || owner === uid) {
      code = candidate;
      break;
    }
  }
  if (!code) throw new Error('無法產生好友代碼');
  card.code = code;
  if (!card.createdAt) card.createdAt = now;
  await kv.put(codeKey(code), uid);
  await kv.put(cardKey(uid), JSON.stringify(card));
  return card;
}

async function listNames(kv, prefix) {
  const listed = await kv.list({ prefix, limit: 1000 });
  return (listed.keys || [])
    .map((k) => String(k.name))
    .filter((name) => name.startsWith(prefix))
    .sort();
}

async function countPrefix(kv, prefix) {
  return (await listNames(kv, prefix)).length;
}

async function buildRequestItems(kv, ownerUid, otherUids, kind) {
  const items = [];
  for (const other of otherUids) {
    const card = await readCard(kv, other);
    if (!card) continue;
    const key = kind === 'in' ? reqInKey(ownerUid, other) : reqOutKey(ownerUid, other);
    let requestedAt = 0;
    try {
      const data = JSON.parse((await kv.get(key)) || 'null');
      requestedAt = Number(data && data.createdAt) || 0;
    } catch {
      requestedAt = 0;
    }
    items.push({ card: publicCard(card), requestedAt });
  }
  items.sort((a, b) => b.requestedAt - a.requestedAt || (a.card.uid < b.card.uid ? -1 : a.card.uid > b.card.uid ? 1 : 0));
  return items;
}

export function publicNudge(n) {
  return {
    id: n.id,
    fromUid: n.fromUid,
    fromName: n.fromName || '好友',
    fromEmoji: CARD_EMOJIS.includes(n.fromEmoji) ? n.fromEmoji : CARD_EMOJIS[0],
    fromTheme: CARD_THEMES.includes(n.fromTheme) ? n.fromTheme : CARD_THEMES[0],
    message: n.message || '',
    createdAt: Number(n.createdAt) || 0,
    read: n.read === true,
  };
}

async function readNudges(kv, uid) {
  const prefix = nudgePrefix(uid);
  const names = await listNames(kv, prefix);
  const values = await Promise.all(names.map((name) => kv.get(name)));
  const out = [];
  for (let i = 0; i < names.length; i++) {
    const id = names[i].slice(prefix.length);
    if (!NUDGE_ID_RE.test(id) || !values[i]) continue;
    try {
      const raw = JSON.parse(values[i]);
      if (!raw || raw.toUid !== uid || raw.id !== id) continue;
      out.push(publicNudge(raw));
    } catch {
      // Ignore malformed entries.
    }
  }
  out.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  return out;
}

async function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > maxBytes) return { error: '請求內容過大', status: 413 };
  const text = await request.text();
  if (text.length > maxBytes) return { error: '請求內容過大', status: 413 };
  if (!text.trim()) return { body: {} };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: '請求內容不是有效 JSON' };
  }
}

function requireBodyObject(parsed) {
  if (parsed.error) return parsed;
  const body = parsed.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: '請求資料格式不正確', status: 400 };
  }
  return { body };
}

async function authOrFail(request, env) {
  const kv = getKv(env);
  if (!kv) return { response: fail('好友服務尚未設定完成', 503) };
  const auth = await verifyFirebaseToken(request, env);
  if (auth.error) return { response: fail(auth.error, auth.status) };
  if (!validUid(auth.uid)) return { response: fail('登入帳號格式不正確', 401) };
  return { kv, auth };
}

async function friendshipLimitError(kv, a, b) {
  const [countA, countB] = await Promise.all([countPrefix(kv, edgePrefix(a)), countPrefix(kv, edgePrefix(b))]);
  if (countA >= MAX_FRIENDS || countB >= MAX_FRIENDS) return `好友人數已達上限（${MAX_FRIENDS} 人）`;
  return '';
}

async function writeFriendship(kv, a, b, now) {
  await Promise.all([
    kv.put(edgeKey(a, b), JSON.stringify({ uid: a, friendUid: b, since: now }), { metadata: { since: now } }),
    kv.put(edgeKey(b, a), JSON.stringify({ uid: b, friendUid: a, since: now }), { metadata: { since: now } }),
  ]);
}

async function handleOverview(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const me = await ensureCard(kv, auth);

  const friendUids = (await listNames(kv, edgePrefix(me.uid))).map((name) => name.slice(edgePrefix(me.uid).length));
  const incomingUids = (await listNames(kv, reqInPrefix(me.uid))).map((name) => name.slice(reqInPrefix(me.uid).length));
  const outgoingUids = (await listNames(kv, reqOutPrefix(me.uid))).map((name) => name.slice(reqOutPrefix(me.uid).length));

  const [friendCards, incoming, outgoing, allNudges] = await Promise.all([
    Promise.all(friendUids.map((uid) => readCard(kv, uid))),
    buildRequestItems(kv, me.uid, incomingUids, 'in'),
    buildRequestItems(kv, me.uid, outgoingUids, 'out'),
    readNudges(kv, me.uid),
  ]);
  const friends = friendCards
    .filter((card) => !!card)
    .map((card) => publicCard(card))
    .sort((a, b) => (a.displayName < b.displayName ? -1 : a.displayName > b.displayName ? 1 : a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0));

  return json({
    card: publicCard(me),
    friends,
    incoming,
    outgoing,
    nudges: allNudges.slice(0, MAX_NUDGES_KEPT),
    unread: allNudges.filter((n) => !n.read).length,
  });
}

async function handleUpdateCard(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const parsed = requireBodyObject(await readJsonBody(request));
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const body = parsed.body;

  if (typeof body.displayName !== 'string') return fail('請填寫名片暱稱', 400);
  const rawName = body.displayName.trim();
  if (!cleanText(rawName, 20)) return fail('請填寫名片暱稱', 400);
  if (rawName.length > 20) return fail('名片暱稱最多 20 字', 400);

  const rawMotto = body.motto == null ? '' : body.motto;
  if (typeof rawMotto !== 'string') return fail('名片狀態格式不正確', 400);
  const mottoTrim = rawMotto.trim();
  if (mottoTrim.length > 40) return fail('名片狀態最多 40 字', 400);

  if (!CARD_EMOJIS.includes(body.emoji)) return fail('請選擇名片頭像', 400);
  if (!CARD_THEMES.includes(body.theme)) return fail('請選擇名片主題', 400);

  const me = await ensureCard(kv, auth);
  const updated = {
    ...me,
    displayName: cleanText(rawName, 20),
    motto: cleanText(mottoTrim, 40),
    emoji: body.emoji,
    theme: body.theme,
    updatedAt: Date.now(),
  };
  await kv.put(cardKey(me.uid), JSON.stringify(updated));
  return json({ card: publicCard(updated) });
}

async function handleCreateRequest(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const parsed = requireBodyObject(await readJsonBody(request));
  if (parsed.error) return fail(parsed.error, parsed.status || 400);

  const code = typeof parsed.body.code === 'string' ? normalizeCode(parsed.body.code) : '';
  if (code.length !== CODE_LENGTH) return fail('請輸入 8 碼好友代碼（例如 ABCD-EFGH）', 400);
  const me = await ensureCard(kv, auth);
  const targetUid = await kv.get(codeKey(code));
  if (!targetUid || !validUid(targetUid)) return fail('找不到這個好友代碼', 404);
  if (targetUid === me.uid) return fail('不能加自己為好友', 400);
  const target = await readCard(kv, targetUid);
  if (!target) return fail('找不到這個好友代碼', 404);

  if (await kv.get(edgeKey(me.uid, targetUid))) return fail('你們已經是好友了', 409);

  // The other person already invited me: accept immediately.
  if (await kv.get(reqInKey(me.uid, targetUid))) {
    const limitError = await friendshipLimitError(kv, me.uid, targetUid);
    if (limitError) return fail(limitError, 400);
    const now = Date.now();
    await writeFriendship(kv, me.uid, targetUid, now);
    await Promise.all([
      kv.delete(reqInKey(me.uid, targetUid)),
      kv.delete(reqOutKey(targetUid, me.uid)),
    ]);
    return json({ status: 'accepted', card: publicCard(target) });
  }

  if (await kv.get(reqOutKey(me.uid, targetUid))) {
    return fail('已送出好友邀請，等待對方確認', 409);
  }
  if ((await countPrefix(kv, reqOutPrefix(me.uid))) >= MAX_OUTGOING) {
    return fail(`最多同時等待 ${MAX_OUTGOING} 個好友邀請`, 400);
  }
  if ((await countPrefix(kv, reqInPrefix(targetUid))) >= MAX_INCOMING) {
    return fail('對方的好友邀請已滿，請稍後再試', 400);
  }

  const now = Date.now();
  await Promise.all([
    kv.put(reqOutKey(me.uid, targetUid), JSON.stringify({ fromUid: me.uid, toUid: targetUid, createdAt: now }), {
      metadata: { createdAt: now },
    }),
    kv.put(reqInKey(targetUid, me.uid), JSON.stringify({ fromUid: me.uid, toUid: targetUid, createdAt: now }), {
      metadata: { createdAt: now },
    }),
  ]);
  return json({ status: 'pending', card: publicCard(target) }, 201);
}

async function handleAcceptRequest(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const parsed = requireBodyObject(await readJsonBody(request));
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const fromUid = typeof parsed.body.uid === 'string' ? parsed.body.uid : '';
  if (!validUid(fromUid)) return fail('好友帳號不正確', 400);
  if (fromUid === auth.uid) return fail('不能加自己為好友', 400);

  const me = await ensureCard(kv, auth);
  if (await kv.get(edgeKey(me.uid, fromUid))) {
    await Promise.all([
      kv.delete(reqInKey(me.uid, fromUid)),
      kv.delete(reqOutKey(fromUid, me.uid)),
    ]);
    return json({ ok: true, already: true });
  }
  if (!(await kv.get(reqInKey(me.uid, fromUid)))) {
    return fail('這則好友邀請已不存在或已取消', 404);
  }
  const fromCard = await readCard(kv, fromUid);
  if (!fromCard) return fail('找不到這位使用者', 404);
  const limitError = await friendshipLimitError(kv, me.uid, fromUid);
  if (limitError) return fail(limitError, 400);

  const now = Date.now();
  await writeFriendship(kv, me.uid, fromUid, now);
  await Promise.all([
    kv.delete(reqInKey(me.uid, fromUid)),
    kv.delete(reqOutKey(fromUid, me.uid)),
  ]);
  return json({ ok: true, card: publicCard(fromCard) });
}

async function handleDeclineRequest(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const parsed = requireBodyObject(await readJsonBody(request));
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const otherUid = typeof parsed.body.uid === 'string' ? parsed.body.uid : '';
  if (!validUid(otherUid)) return fail('好友帳號不正確', 400);

  const incomingKey = reqInKey(auth.uid, otherUid);
  const outgoingKey = reqOutKey(auth.uid, otherUid);
  const [incoming, outgoing] = await Promise.all([kv.get(incomingKey), kv.get(outgoingKey)]);
  if (!incoming && !outgoing) return fail('找不到這則好友邀請', 404);

  const deletes = [];
  if (incoming) {
    deletes.push(kv.delete(incomingKey), kv.delete(reqOutKey(otherUid, auth.uid)));
  }
  if (outgoing) {
    deletes.push(kv.delete(outgoingKey), kv.delete(reqInKey(otherUid, auth.uid)));
  }
  await Promise.all(deletes);
  return json({ ok: true, direction: incoming ? 'incoming' : 'outgoing' });
}

async function handleRemoveFriend(request, env, friendUid) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  if (!validUid(friendUid) || friendUid === auth.uid) return fail('找不到這位好友', 404);
  const key = edgeKey(auth.uid, friendUid);
  if (!(await kv.get(key))) return fail('找不到這位好友', 404);
  await Promise.all([kv.delete(key), kv.delete(edgeKey(friendUid, auth.uid))]);
  return json({ ok: true });
}

function randomHex(bytes = 4) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function handleSendNudge(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const parsed = requireBodyObject(await readJsonBody(request));
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const body = parsed.body;

  const toUid = typeof body.toUid === 'string' ? body.toUid : '';
  if (!validUid(toUid)) return fail('好友帳號不正確', 400);
  if (toUid === auth.uid) return fail('不能提醒自己', 400);
  if (typeof body.message !== 'string') return fail('請輸入提醒內容', 400);
  const messageRaw = body.message.trim();
  if (!cleanText(messageRaw, 60)) return fail('請輸入提醒內容', 400);
  if (messageRaw.length > 60) return fail('提醒內容最多 60 字', 400);
  const message = cleanText(messageRaw, 60);

  const me = await ensureCard(kv, auth);
  if (!(await kv.get(edgeKey(me.uid, toUid)))) return fail('只能提醒好友讀書', 403);
  const target = await readCard(kv, toUid);
  if (!target) return fail('找不到這位好友', 404);

  const now = Date.now();
  const id = `${String(now).padStart(13, '0')}-${randomHex(4)}`;
  const nudge = {
    id,
    fromUid: me.uid,
    toUid,
    fromName: me.displayName,
    fromEmoji: me.emoji,
    fromTheme: me.theme,
    message,
    createdAt: now,
    read: false,
  };
  const key = nudgeKey(toUid, id);
  await kv.put(key, JSON.stringify(nudge));

  // Keep only the newest MAX_NUDGES_KEPT nudges for the receiver.
  const prefix = nudgePrefix(toUid);
  const names = await listNames(kv, prefix);
  if (names.length > MAX_NUDGES_KEPT) {
    await Promise.all(names.slice(0, names.length - MAX_NUDGES_KEPT).map((name) => kv.delete(name)));
  }
  return json({ ok: true, nudge: publicNudge(nudge), to: publicCard(target) }, 201);
}

async function handleMarkRead(request, env) {
  const gate = await authOrFail(request, env);
  if (gate.response) return gate.response;
  const { kv, auth } = gate;
  const parsed = requireBodyObject(await readJsonBody(request));
  if (parsed.error) return fail(parsed.error, parsed.status || 400);
  const rawId = parsed.body.id;
  if (rawId != null && typeof rawId !== 'string') return fail('提醒編號不正確', 400);
  const id = typeof rawId === 'string' ? rawId.trim() : '';

  if (id) {
    if (!NUDGE_ID_RE.test(id)) return fail('提醒編號不正確', 400);
    const key = nudgeKey(auth.uid, id);
    let nudge;
    try {
      nudge = JSON.parse((await kv.get(key)) || 'null');
    } catch {
      nudge = null;
    }
    if (!nudge || nudge.toUid !== auth.uid || nudge.id !== id) return fail('找不到這則讀書提醒', 404);
    if (nudge.read === true) return json({ ok: true, updated: 0, id });
    await kv.put(key, JSON.stringify({ ...nudge, read: true }));
    return json({ ok: true, updated: 1, id });
  }

  const prefix = nudgePrefix(auth.uid);
  const names = await listNames(kv, prefix);
  const values = await Promise.all(names.map((name) => kv.get(name)));
  const puts = [];
  for (let i = 0; i < names.length; i++) {
    const nudgeId = names[i].slice(prefix.length);
    if (!NUDGE_ID_RE.test(nudgeId) || !values[i]) continue;
    try {
      const nudge = JSON.parse(values[i]);
      if (!nudge || nudge.toUid !== auth.uid || nudge.id !== nudgeId || nudge.read === true) continue;
      puts.push(kv.put(names[i], JSON.stringify({ ...nudge, read: true })));
    } catch {
      // Ignore malformed entries.
    }
  }
  await Promise.all(puts);
  return json({ ok: true, updated: puts.length });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const tail = url.pathname.replace(/^\/api\/friends\/?/, '').replace(/\/+$/, '');
  let segs;
  try {
    segs = tail ? tail.split('/').map((s) => decodeURIComponent(s)) : [];
  } catch {
    return fail('網址格式不正確', 400);
  }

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
    if (segs.length === 0) {
      if (request.method === 'GET') return await handleOverview(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 1 && segs[0] === 'card') {
      if (request.method === 'PUT') return await handleUpdateCard(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 1 && segs[0] === 'requests') {
      if (request.method === 'POST') return await handleCreateRequest(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 2 && segs[0] === 'requests' && segs[1] === 'accept') {
      if (request.method === 'POST') return await handleAcceptRequest(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 2 && segs[0] === 'requests' && segs[1] === 'decline') {
      if (request.method === 'POST') return await handleDeclineRequest(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 1 && segs[0] === 'nudges') {
      if (request.method === 'POST') return await handleSendNudge(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 2 && segs[0] === 'nudges' && segs[1] === 'read') {
      if (request.method === 'POST') return await handleMarkRead(request, env);
      return fail('不支援的請求方法', 405);
    }
    if (segs.length === 1) {
      if (request.method === 'DELETE') return await handleRemoveFriend(request, env, segs[0]);
      return fail('不支援的請求方法', 405);
    }
    return fail('找不到好友服務端點', 404);
  } catch {
    return fail('好友服務暫時無法使用，請稍後再試', 500);
  }
}
