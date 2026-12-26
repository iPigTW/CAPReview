import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

import {
  MAX_NOTIFICATIONS_PER_CHECK,
  MAX_NOTIFIED_IDS_KEPT,
  FRIEND_EMOJIS,
  FRIEND_THEMES,
  NUDGE_PRESETS,
  cardTheme,
  formatFriendCode,
  formatFriendCodeInput,
  friendsBadgeCount,
  isValidFriendCode,
  mergeNotifiedIds,
  normalizeFriendCode,
  normalizeFriendCardInput,
  normalizeNudgeMessage,
  parseFriendCardResponse,
  parseFriendRequestResult,
  parseFriendsOverview,
  selectNewUnreadNudges,
  timeAgo,
  validateFriendCardInput,
  validateNudgeMessage,
  type FriendCardInput,
} from './friends';
// @ts-expect-error JS Pages Function (no type declarations)
import { onRequest } from '../../functions/api/friends/[[path]].js';
// @ts-expect-error JS helper (no type declarations)
import { clearAuthCaches } from '../../functions/_lib/auth.js';

const validInput: FriendCardInput = {
  displayName: ' 小艾 ',
  motto: ' 每天讀 30 分鐘 ',
  emoji: '📚',
  theme: 'teal',
};

describe('friends pure helpers', () => {
  test('friend code formatting, live input and validation', () => {
    expect(normalizeFriendCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(formatFriendCode('abcdefgh')).toBe('ABCD-EFGH');
    expect(formatFriendCode('abc')).toBe('ABC');
    expect(formatFriendCodeInput('ab cd-ef!ghZZ')).toBe('ABCD-EFGH');
    expect(formatFriendCodeInput('abc')).toBe('ABC');
    expect(isValidFriendCode('ABCD-EFGH')).toBe(true);
    expect(isValidFriendCode('abcdefgh')).toBe(true);
    expect(isValidFriendCode('ABCD-EFG')).toBe(false);
    expect(isValidFriendCode('')).toBe(false);
    expect(isValidFriendCode('ABCD$EFG')).toBe(false);
  });

  test('friend card validation and normalisation', () => {
    expect(validateFriendCardInput(validInput)).toBeNull();
    expect(normalizeFriendCardInput(validInput)).toEqual({
      displayName: '小艾',
      motto: '每天讀 30 分鐘',
      emoji: '📚',
      theme: 'teal',
    });
    expect(validateFriendCardInput({ ...validInput, displayName: '   ' })).toBe('請填寫名片暱稱');
    expect(validateFriendCardInput({ ...validInput, displayName: 'x'.repeat(21) })).toBe('名片暱稱最多 20 字');
    expect(validateFriendCardInput({ ...validInput, motto: 'x'.repeat(41) })).toBe('名片狀態最多 40 字');
    expect(validateFriendCardInput({ ...validInput, emoji: '🙈' as FriendCardInput['emoji'] })).toBe('請選擇名片頭像');
    expect(validateFriendCardInput({ ...validInput, theme: 'neon' as FriendCardInput['theme'] })).toBe('請選擇名片主題');
    // Normalising unknown values falls back safely.
    expect(
      normalizeFriendCardInput({
        ...validInput,
        emoji: '🙈' as FriendCardInput['emoji'],
        theme: 'neon' as FriendCardInput['theme'],
        motto: 'x'.repeat(60),
      }),
    ).toEqual({ displayName: '小艾', motto: 'x'.repeat(40), emoji: FRIEND_EMOJIS[0], theme: 'teal' });
    expect(FRIEND_EMOJIS.length).toBe(12);
    expect(FRIEND_THEMES.length).toBe(5);
  });

  test('nudge message validation and presets', () => {
    expect(NUDGE_PRESETS.length).toBe(4);
    expect(validateNudgeMessage(' 一起去讀書吧！ ')).toBeNull();
    expect(validateNudgeMessage('   ')).toBe('請輸入提醒內容');
    expect(validateNudgeMessage('x'.repeat(60))).toBeNull();
    expect(validateNudgeMessage('x'.repeat(61))).toBe('提醒內容最多 60 字');
    expect(normalizeNudgeMessage('  快去讀書  ')).toBe('快去讀書');
    expect(normalizeNudgeMessage(` ${'x'.repeat(70)} `)).toBe('x'.repeat(60));
  });

  test('card themes and badge helpers', () => {
    const tealLight = cardTheme('teal', false);
    const tealDark = cardTheme('teal', true);
    expect(tealLight.label).toBe('墨綠');
    expect(tealLight.ink).not.toBe(tealDark.ink);
    expect(cardTheme('unknown', false).id).toBe('teal');
    expect(cardTheme('plum', false).label).toBe('紫櫻');
    for (const theme of FRIEND_THEMES) {
      const meta = cardTheme(theme, false);
      expect(meta.colors.length).toBe(2);
      expect(meta.label.length).toBeGreaterThan(0);
    }
    expect(friendsBadgeCount({ unread: 3, incoming: [{ card: {}, requestedAt: 0 } as never] })).toBe(4);
    expect(friendsBadgeCount({ unread: -1, incoming: [] })).toBe(0);
  });

  test('timeAgo formats recent times', () => {
    const now = new Date(2026, 11, 25, 12, 0, 0).getTime();
    expect(timeAgo(now - 20_000, now)).toBe('剛剛');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 分鐘前');
    expect(timeAgo(now - 2 * 3_600_000, now)).toBe('2 小時前');
    expect(timeAgo(now - 3 * 86_400_000, now)).toBe('3 天前');
    expect(timeAgo(now - 10 * 86_400_000, now)).toBe('12/15');
  });

  test('background notification selection dedupes read/seen nudges and caps per check', () => {
    const nudges = [
      { id: 'n1', read: false },
      { id: 'n2', read: true },
      { id: 'n3', read: false },
      { id: 'n4', read: false },
      { id: 'n5', read: false },
    ];
    expect(selectNewUnreadNudges(nudges, ['n1'], 2).map((n) => n.id)).toEqual(['n3', 'n4']);
    expect(selectNewUnreadNudges(nudges, [], 10).map((n) => n.id)).toEqual(['n1', 'n3', 'n4', 'n5']);
    expect(selectNewUnreadNudges(nudges, ['n1', 'n3', 'n4', 'n5'])).toEqual([]);
    expect(selectNewUnreadNudges(nudges, [], 0)).toEqual([]);
    expect(MAX_NOTIFICATIONS_PER_CHECK).toBe(3);
    expect(mergeNotifiedIds(['old1', 'old2', 'old1'], ['new1', 'old1', 'new2'])).toEqual([
      'new1',
      'old1',
      'new2',
      'old2',
    ]);
    expect(mergeNotifiedIds(['a'], ['b'], 2)).toEqual(['b', 'a']);
    const many = Array.from({ length: 100 }, (_, i) => `id-${i}`);
    const merged = mergeNotifiedIds([], many);
    expect(merged).toHaveLength(MAX_NOTIFIED_IDS_KEPT);
    expect(merged[0]).toBe('id-0');
    expect(merged[merged.length - 1]).toBe(`id-${MAX_NOTIFIED_IDS_KEPT - 1}`);
  });

  test('overview / card / request response parsing', () => {
    const card = {
      uid: 'uid-alice',
      code: 'ABCD-EFGH',
      displayName: '小艾',
      motto: '一起讀書',
      emoji: '✨',
      theme: 'plum',
      createdAt: 100,
      updatedAt: 200,
    };
    const parsed = parseFriendsOverview({
      card,
      friends: [{ ...card, uid: 'uid-bob', code: 'WXYZ-2345', displayName: '阿博', emoji: 'bad', theme: 'bad' }, null],
      incoming: [{ card: { ...card, uid: 'uid-carol', code: 'QQQQ-2222' }, requestedAt: 50 }, { card: null }],
      outgoing: [],
      nudges: [
        {
          id: '1700000000000-abcd1234',
          fromUid: 'uid-carol',
          fromName: 'Carol',
          fromEmoji: '🔥',
          fromTheme: 'gold',
          message: '讀書吧',
          createdAt: 90,
          read: false,
        },
        { bad: true },
      ],
      unread: 2,
    });
    expect(parsed.card).toEqual({
      uid: 'uid-alice',
      code: 'ABCD-EFGH',
      displayName: '小艾',
      motto: '一起讀書',
      emoji: '✨',
      theme: 'plum',
      createdAt: 100,
      updatedAt: 200,
    });
    expect(parsed.friends).toHaveLength(1);
    expect(parsed.friends[0]).toMatchObject({ uid: 'uid-bob', emoji: FRIEND_EMOJIS[0], theme: 'teal' });
    expect(parsed.incoming).toHaveLength(1);
    expect(parsed.incoming[0].requestedAt).toBe(50);
    expect(parsed.nudges).toHaveLength(1);
    expect(parsed.unread).toBe(2);

    // Missing unread falls back to counting unread nudges; malformed root/card throws.
    expect(
      parseFriendsOverview({
        card,
        friends: [],
        incoming: [],
        outgoing: [],
        nudges: [{ id: '1700000000000-abcd1234', fromUid: 'u', message: 'hi' }],
      }).unread,
    ).toBe(1);
    expect(() => parseFriendsOverview(null)).toThrow('好友服務回應格式不正確');
    expect(() => parseFriendsOverview({ ...card })).toThrow('好友服務回應格式不正確');

    expect(parseFriendCardResponse({ card: { ...card, code: 'abcdefgh' } })).toMatchObject({ code: 'ABCD-EFGH' });
    expect(() => parseFriendCardResponse({ card: { ...card, code: 'bad' } })).toThrow('名片回應格式不正確');
    expect(parseFriendRequestResult({ status: 'pending', card })).toMatchObject({ status: 'pending', card: { uid: 'uid-alice' } });
    expect(parseFriendRequestResult({ status: 'accepted' })).toEqual({ status: 'accepted', card: null });
    expect(() => parseFriendRequestResult({ status: 'other' })).toThrow('好友邀請回應格式不正確');
  });
});

/* ------------------------------------------------------------------ */
/* Pages Function handler tests (mock KV + generated Firebase JWTs)     */
/* ------------------------------------------------------------------ */

class MockKV {
  store = new Map<string, { value: string; metadata?: Record<string, unknown> }>();
  async get(key: string): Promise<string | null> {
    return this.store.get(key)?.value ?? null;
  }
  async put(key: string, value: string, opts?: { metadata?: Record<string, unknown> }): Promise<void> {
    this.store.set(key, { value, metadata: opts?.metadata });
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
  async list(opts?: {
    prefix?: string;
    limit?: number;
  }): Promise<{ keys: { name: string; metadata?: Record<string, unknown> }[] }> {
    const prefix = opts?.prefix ?? '';
    return {
      keys: [...this.store.entries()]
        .filter(([name]) => name.startsWith(prefix))
        .slice(0, opts?.limit ?? 1000)
        .map(([name, entry]) => ({ name, metadata: entry.metadata })),
    };
  }
}

const PROJECT_ID = 'capreview-8f179';
const realFetch = globalThis.fetch;
let privateKey: CryptoKey;
let publicJwk: Record<string, unknown>;
let tokenAlice = '';
let tokenBob = '';
let tokenCarol = '';
let tokenDave = '';

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
const enc = (value: unknown) => b64url(new TextEncoder().encode(JSON.stringify(value)));

async function signJwt(payload: Record<string, unknown> = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT', kid: 'test-key-1' };
  const body = {
    aud: PROJECT_ID,
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    sub: 'uid-alice',
    user_id: 'uid-alice',
    email: 'alice@example.com',
    name: 'Alice',
    iat: now,
    exp: now + 3600,
    auth_time: now,
    firebase: { sign_in_provider: 'google.com' },
    ...payload,
  };
  const unsigned = `${enc(header)}.${enc(body)}`;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(sig))}`;
}

beforeAll(async () => {
  clearAuthCaches();
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  privateKey = pair.privateKey;
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  publicJwk = { ...jwk, kid: 'test-key-1', alg: 'RS256', use: 'sig' };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    if (String(input).includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return realFetch(input);
  }) as typeof fetch;
  tokenAlice = await signJwt();
  tokenBob = await signJwt({ sub: 'uid-bob', user_id: 'uid-bob', email: 'bob@example.com', name: 'Bob' });
  tokenCarol = await signJwt({ sub: 'uid-carol', user_id: 'uid-carol', email: 'carol@example.com', name: 'Carol' });
  tokenDave = await signJwt({ sub: 'uid-dave', user_id: 'uid-dave', email: 'dave@example.com', name: '' });
});

afterAll(() => {
  globalThis.fetch = realFetch;
  clearAuthCaches();
});

type CallOpts = {
  as?: string;
  body?: unknown;
  raw?: string;
  env?: Record<string, unknown>;
};

async function call(kv: MockKV | null, method: string, path: string, opts: CallOpts = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.as) headers.Authorization = `Bearer ${opts.as}`;
  const raw = opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined);
  const request = new Request(`https://capreview.pages.dev${path}`, {
    method,
    headers,
    body: method === 'GET' ? undefined : raw,
  });
  const env: Record<string, unknown> = { FIREBASE_PROJECT_ID: PROJECT_ID, ...(kv ? { SHARED_BANKS: kv } : {}), ...(opts.env || {}) };
  const res: Response = await onRequest({ request, env, params: {} });
  const text = await res.text();
  return { status: res.status, text, data: text ? JSON.parse(text) : null, headers: res.headers };
}

const API = '/api/friends';

async function overview(kv: MockKV, token: string) {
  const r = await call(kv, 'GET', API, { as: token });
  expect(r.status).toBe(200);
  return r.data as {
    card: { uid: string; code: string; displayName: string; motto: string; emoji: string; theme: string; createdAt: number; updatedAt: number };
    friends: { uid: string; displayName: string; emoji: string; theme: string }[];
    incoming: { card: { uid: string; displayName: string }; requestedAt: number }[];
    outgoing: { card: { uid: string; displayName: string }; requestedAt: number }[];
    nudges: {
      id: string;
      fromUid: string;
      fromName: string;
      fromEmoji: string;
      fromTheme: string;
      message: string;
      createdAt: number;
      read: boolean;
    }[];
    unread: number;
  };
}

describe('friends Pages Function API', () => {
  test('OPTIONS preflight and authentication gates', async () => {
    const kv = new MockKV();
    let r = await call(kv, 'OPTIONS', API);
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(r.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
    expect(r.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');

    const endpoints: [string, string, unknown?][] = [
      ['GET', API],
      ['PUT', `${API}/card`, validInput],
      ['POST', `${API}/requests`, { code: 'ABCD-EFGH' }],
      ['POST', `${API}/requests/accept`, { uid: 'uid-bob' }],
      ['POST', `${API}/requests/decline`, { uid: 'uid-bob' }],
      ['DELETE', `${API}/uid-bob`],
      ['POST', `${API}/nudges`, { toUid: 'uid-bob', message: 'hi' }],
      ['POST', `${API}/nudges/read`, {}],
    ];
    for (const [method, path, body] of endpoints) {
      r = await call(kv, method, path, { body });
      expect(r.status).toBe(401);
      expect(r.data.error).toContain('請先登入');
      r = await call(kv, method, path, { as: 'not-a-jwt', body });
      expect(r.status).toBe(401);
    }
    expect(kv.store.size).toBe(0);

    // Missing KV binding -> 503.
    r = await call(null, 'GET', API, { as: tokenAlice });
    expect(r.status).toBe(503);
    expect(r.data.error).toContain('尚未設定');
    // FRIENDS binding fallback is also supported.
    r = await call(null, 'GET', API, { as: tokenAlice, env: { FRIENDS: kv } });
    expect(r.status).toBe(200);
  });

  test('GET overview creates a stable card with a unique friend code (no email exposed)', async () => {
    const kv = new MockKV();
    const alice = await overview(kv, tokenAlice);
    expect(alice.card).toMatchObject({ uid: 'uid-alice', displayName: 'Alice', motto: '', emoji: '📚', theme: 'teal' });
    expect(alice.card.code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(alice.card.createdAt).toBeGreaterThan(0);
    expect(alice.friends).toEqual([]);
    expect(alice.incoming).toEqual([]);
    expect(alice.outgoing).toEqual([]);
    expect(alice.nudges).toEqual([]);
    expect(alice.unread).toBe(0);
    expect(Object.keys(alice.card)).not.toContain('email');
    expect(JSON.stringify(alice)).not.toContain('@example.com');

    const again = await overview(kv, tokenAlice);
    expect(again.card.code).toBe(alice.card.code);

    const bob = await overview(kv, tokenBob);
    expect(bob.card.code).not.toBe(alice.card.code);
    const carol = await overview(kv, tokenCarol);
    expect(new Set([alice.card.code, bob.card.code, carol.card.code]).size).toBe(3);

    // Missing display name falls back to the email local part; email itself is not returned.
    const dave = await overview(kv, tokenDave);
    expect(dave.card.displayName).toBe('dave');
    expect(JSON.stringify(dave)).not.toContain('@example.com');
    // JSON stored in KV never contains email addresses either.
    expect([...kv.store.values()].map((v) => v.value).join('\n')).not.toContain('@example.com');
  });

  test('PUT card validates fields and updates the card while keeping the friend code', async () => {
    const kv = new MockKV();
    const before = await overview(kv, tokenAlice);
    const bobBefore = await overview(kv, tokenBob);

    let r = await call(kv, 'PUT', `${API}/card`, {
      as: tokenAlice,
      body: { displayName: '  小艾  ', motto: ' 每天讀 30 分鐘 ', emoji: '🚀', theme: 'plum' },
    });
    expect(r.status).toBe(200);
    expect(r.data.card).toMatchObject({
      uid: 'uid-alice',
      code: before.card.code,
      displayName: '小艾',
      motto: '每天讀 30 分鐘',
      emoji: '🚀',
      theme: 'plum',
      createdAt: before.card.createdAt,
    });
    expect(r.data.card.updatedAt).toBeGreaterThanOrEqual(before.card.updatedAt);
    expect(JSON.stringify(r.data)).not.toContain('@example.com');
    const after = await overview(kv, tokenAlice);
    expect(after.card).toMatchObject({ displayName: '小艾', motto: '每天讀 30 分鐘', emoji: '🚀', theme: 'plum' });
    // Bob's card is unaffected.
    expect(await overview(kv, tokenBob)).toMatchObject({ card: { displayName: 'Bob', code: bobBefore.card.code } });

    const badBodies: [unknown, number, string][] = [
      [{ ...validInput, displayName: '' }, 400, '請填寫名片暱稱'],
      [{ ...validInput, displayName: '   ' }, 400, '請填寫名片暱稱'],
      [{ ...validInput, displayName: 123 }, 400, '請填寫名片暱稱'],
      [{ ...validInput, displayName: 'x'.repeat(21) }, 400, '名片暱稱最多 20 字'],
      [{ ...validInput, motto: 'x'.repeat(41) }, 400, '名片狀態最多 40 字'],
      [{ ...validInput, motto: 5 }, 400, '名片狀態格式不正確'],
      [{ ...validInput, emoji: '🙈' }, 400, '請選擇名片頭像'],
      [{ ...validInput, theme: 'neon' }, 400, '請選擇名片主題'],
      [[], 400, '請求資料格式不正確'],
      [null, 400, '請求資料格式不正確'],
      [{ ...validInput, displayName: 'x'.repeat(9000) }, 413, '請求內容過大'],
    ];
    for (const [body, status, text] of badBodies) {
      r = await call(kv, 'PUT', `${API}/card`, { as: tokenAlice, body });
      expect(r.status).toBe(status);
      expect(r.data.error).toContain(text);
    }
    r = await call(kv, 'PUT', `${API}/card`, { as: tokenAlice, raw: '{bad' });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('請求內容不是有效 JSON');
    const still = (await overview(kv, tokenAlice)).card;
    expect(still).toMatchObject({ displayName: '小艾', emoji: '🚀', theme: 'plum' });
  });

  test('friend request, accept, nudges, read markers and removal', async () => {
    const kv = new MockKV();
    const alice = await overview(kv, tokenAlice);
    const bob = await overview(kv, tokenBob);
    await overview(kv, tokenCarol);

    // Invalid codes.
    let r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: 'abc' } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('8 碼好友代碼');
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: 'ZZZZ-ZZZZ' } });
    expect(r.status).toBe(404);
    expect(r.data.error).toContain('找不到這個好友代碼');
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: alice.card.code } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('不能加自己');

    // Send by lower-case code with dash.
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: bob.card.code.toLowerCase() } });
    expect(r.status).toBe(201);
    expect(r.data).toMatchObject({ status: 'pending', card: { uid: 'uid-bob', displayName: 'Bob' } });
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: bob.card.code } });
    expect(r.status).toBe(409);
    expect(r.data.error).toContain('已送出好友邀請');

    let a = await overview(kv, tokenAlice);
    let b = await overview(kv, tokenBob);
    expect(a.outgoing.map((x) => x.card.uid)).toEqual(['uid-bob']);
    expect(a.incoming).toEqual([]);
    expect(b.incoming.map((x) => x.card.uid)).toEqual(['uid-alice']);
    expect(b.outgoing).toEqual([]);
    expect(a.friends).toEqual([]);

    // Only the recipient can accept.
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenCarol, body: { uid: 'uid-alice' } });
    expect(r.status).toBe(404);
    expect(r.data.error).toContain('好友邀請已不存在');
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenBob, body: { uid: 'uid-bob' } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('不能加自己');
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenBob, body: { uid: 'uid-alice' } });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ ok: true, card: { uid: 'uid-alice' } });
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenBob, body: { uid: 'uid-alice' } });
    expect(r.status).toBe(200);
    expect(r.data.already).toBe(true);

    a = await overview(kv, tokenAlice);
    b = await overview(kv, tokenBob);
    expect(a.friends.map((f) => f.uid)).toEqual(['uid-bob']);
    expect(b.friends.map((f) => f.uid)).toEqual(['uid-alice']);
    expect(a.incoming).toEqual([]);
    expect(a.outgoing).toEqual([]);
    expect(b.incoming).toEqual([]);
    expect(b.outgoing).toEqual([]);

    // Already friends.
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: bob.card.code } });
    expect(r.status).toBe(409);
    expect(r.data.error).toContain('已經是好友');

    // Nudges: only friends; validates message; snapshots sender card.
    r = await call(kv, 'POST', `${API}/nudges`, { as: tokenCarol, body: { toUid: 'uid-bob', message: '一起讀書' } });
    expect(r.status).toBe(403);
    expect(r.data.error).toContain('只能提醒好友');
    r = await call(kv, 'POST', `${API}/nudges`, { as: tokenBob, body: { toUid: 'uid-bob', message: '自己' } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('不能提醒自己');
    r = await call(kv, 'POST', `${API}/nudges`, { as: tokenAlice, body: { toUid: 'uid-bob', message: '   ' } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('請輸入提醒內容');
    r = await call(kv, 'POST', `${API}/nudges`, { as: tokenAlice, body: { toUid: 'uid-bob', message: 'x'.repeat(61) } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('最多 60 字');

    // Update Alice's card first so the nudge carries the updated name/theme.
    await call(kv, 'PUT', `${API}/card`, {
      as: tokenAlice,
      body: { displayName: '小艾', motto: '一起衝', emoji: '🚀', theme: 'plum' },
    });
    r = await call(kv, 'POST', `${API}/nudges`, {
      as: tokenAlice,
      body: { toUid: 'uid-bob', message: '  一起去讀書吧！ ' },
    });
    expect(r.status).toBe(201);
    expect(r.data).toMatchObject({
      ok: true,
      nudge: { fromUid: 'uid-alice', fromName: '小艾', fromEmoji: '🚀', fromTheme: 'plum', message: '一起去讀書吧！', read: false },
    });
    const nudgeId = r.data.nudge.id as string;
    expect(nudgeId).toMatch(/^\d{13}-[a-z0-9]{8}$/);

    b = await overview(kv, tokenBob);
    a = await overview(kv, tokenAlice);
    expect(b.nudges).toHaveLength(1);
    expect(b.unread).toBe(1);
    expect(b.nudges[0]).toMatchObject({
      id: nudgeId,
      fromUid: 'uid-alice',
      fromName: '小艾',
      fromEmoji: '🚀',
      fromTheme: 'plum',
      message: '一起去讀書吧！',
      read: false,
    });
    expect(a.nudges).toEqual([]);
    expect(a.unread).toBe(0);

    // Mark one read.
    r = await call(kv, 'POST', `${API}/nudges/read`, { as: tokenBob, body: { id: nudgeId } });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ ok: true, updated: 1, id: nudgeId });
    b = await overview(kv, tokenBob);
    expect(b.unread).toBe(0);
    expect(b.nudges[0].read).toBe(true);
    r = await call(kv, 'POST', `${API}/nudges/read`, { as: tokenBob, body: { id: nudgeId } });
    expect(r.status).toBe(200);
    expect(r.data.updated).toBe(0);

    // Invalid / unknown / other user's nudge id.
    r = await call(kv, 'POST', `${API}/nudges/read`, { as: tokenBob, body: { id: 'bad' } });
    expect(r.status).toBe(400);
    r = await call(kv, 'POST', `${API}/nudges/read`, { as: tokenBob, body: { id: '0000000000000-abcdef12' } });
    expect(r.status).toBe(404);
    r = await call(kv, 'POST', `${API}/nudges`, { as: tokenAlice, body: { toUid: 'uid-bob', message: '再讀 10 分鐘' } });
    const secondId = r.data.nudge.id as string;
    r = await call(kv, 'POST', `${API}/nudges/read`, { as: tokenCarol, body: { id: secondId } });
    expect(r.status).toBe(404);

    // Mark all read.
    r = await call(kv, 'POST', `${API}/nudges/read`, { as: tokenBob, body: {} });
    expect(r.status).toBe(200);
    expect(r.data.updated).toBe(1);
    b = await overview(kv, tokenBob);
    expect(b.unread).toBe(0);
    expect(b.nudges).toHaveLength(2);
    expect(b.nudges.every((n) => n.read)).toBe(true);
    // Carol's inbox was unaffected.
    expect((await overview(kv, tokenCarol)).nudges).toEqual([]);

    // Remove friend (both directions), then nudges are forbidden.
    r = await call(kv, 'DELETE', `${API}/uid-alice`, { as: tokenBob });
    expect(r.status).toBe(200);
    r = await call(kv, 'DELETE', `${API}/uid-alice`, { as: tokenBob });
    expect(r.status).toBe(404);
    a = await overview(kv, tokenAlice);
    b = await overview(kv, tokenBob);
    expect(a.friends).toEqual([]);
    expect(b.friends).toEqual([]);
    r = await call(kv, 'POST', `${API}/nudges`, { as: tokenAlice, body: { toUid: 'uid-bob', message: '還在嗎' } });
    expect(r.status).toBe(403);
    // Existing nudges stay readable after removing the friend.
    b = await overview(kv, tokenBob);
    expect(b.nudges).toHaveLength(2);
    expect(JSON.stringify(b)).not.toContain('@example.com');
  });

  test('auto-accept mutual requests, decline incoming, cancel outgoing, live card updates', async () => {
    const kv = new MockKV();
    const alice = await overview(kv, tokenAlice);
    const bob = await overview(kv, tokenBob);
    const carol = await overview(kv, tokenCarol);

    // Bob -> Alice pending; then Alice -> Bob auto-accepts.
    let r = await call(kv, 'POST', `${API}/requests`, { as: tokenBob, body: { code: alice.card.code } });
    expect(r.status).toBe(201);
    expect(r.data.status).toBe('pending');
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: bob.card.code } });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ status: 'accepted', card: { uid: 'uid-bob' } });
    let a = await overview(kv, tokenAlice);
    let b = await overview(kv, tokenBob);
    expect(a.friends.map((f) => f.uid)).toEqual(['uid-bob']);
    expect(b.friends.map((f) => f.uid)).toEqual(['uid-alice']);
    expect(a.incoming).toEqual([]);
    expect(b.outgoing).toEqual([]);

    // Incoming decline (Alice -> Carol).
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: carol.card.code } });
    expect(r.status).toBe(201);
    // Carol sees Alice's updated card name (小艾) from the test above? Fresh KV: Alice is still Alice.
    let c = await overview(kv, tokenCarol);
    expect(c.incoming.map((x) => x.card.displayName)).toEqual(['Alice']);
    await call(kv, 'PUT', `${API}/card`, {
      as: tokenAlice,
      body: { displayName: '小艾', motto: '一起衝', emoji: '🚀', theme: 'plum' },
    });
    c = await overview(kv, tokenCarol);
    expect(c.incoming[0].card).toMatchObject({ displayName: '小艾', motto: '一起衝', emoji: '🚀', theme: 'plum' });
    r = await call(kv, 'POST', `${API}/requests/decline`, { as: tokenCarol, body: { uid: 'uid-alice' } });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ ok: true, direction: 'incoming' });
    expect((await overview(kv, tokenCarol)).incoming).toEqual([]);
    expect((await overview(kv, tokenAlice)).outgoing).toEqual([]);
    r = await call(kv, 'POST', `${API}/requests/decline`, { as: tokenCarol, body: { uid: 'uid-alice' } });
    expect(r.status).toBe(404);

    // Outgoing cancel (Bob -> Carol).
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenBob, body: { code: carol.card.code } });
    expect(r.status).toBe(201);
    expect((await overview(kv, tokenCarol)).incoming).toHaveLength(1);
    r = await call(kv, 'POST', `${API}/requests/decline`, { as: tokenBob, body: { uid: 'uid-carol' } });
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ ok: true, direction: 'outgoing' });
    expect((await overview(kv, tokenCarol)).incoming).toEqual([]);
    expect((await overview(kv, tokenBob)).outgoing).toEqual([]);

    // Accepting someone else's request fails; a recipient can still accept after the live card edit.
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenCarol, body: { code: bob.card.code } });
    expect(r.status).toBe(201);
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenBob, body: { uid: 'uid-carol' } });
    expect(r.status).toBe(200);
    expect(r.data.card).toMatchObject({ uid: 'uid-carol', displayName: 'Carol' });
    expect((await overview(kv, tokenBob)).friends.map((f) => f.uid).sort()).toEqual(['uid-alice', 'uid-carol']);
    b = await overview(kv, tokenBob);
    a = await overview(kv, tokenAlice);
    expect(b.friends.find((f) => f.uid === 'uid-alice')).toMatchObject({ displayName: '小艾', emoji: '🚀', theme: 'plum' });
    expect(a.friends[0]).toMatchObject({ uid: 'uid-bob', displayName: 'Bob' });
  });

  test('limits, malformed routes and nudge retention', async () => {
    const kv = new MockKV();
    const alice = await overview(kv, tokenAlice);
    await overview(kv, tokenBob);
    await overview(kv, tokenCarol);

    // Outgoing request limit (30).
    for (let i = 0; i < 30; i++) {
      await kv.put(`friend:reqout:uid-alice:ghost-${i}`, JSON.stringify({ createdAt: i }), { metadata: { createdAt: i } });
    }
    let r = await call(kv, 'POST', `${API}/requests`, { as: tokenAlice, body: { code: (await overview(kv, tokenBob)).card.code } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('最多同時等待 30 個好友邀請');

    // Incoming request limit (100).
    for (let i = 0; i < 100; i++) {
      await kv.put(`friend:reqin:uid-bob:ghost-${i}`, JSON.stringify({ createdAt: i }), { metadata: { createdAt: i } });
    }
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenCarol, body: { code: (await overview(kv, tokenBob)).card.code } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('對方的好友邀請已滿');

    // Friend limit (100): Carol -> Alice, then Alice accepts -> rejected.
    r = await call(kv, 'POST', `${API}/requests`, { as: tokenCarol, body: { code: alice.card.code } });
    expect(r.status).toBe(201);
    for (let i = 0; i < 100; i++) {
      await kv.put(`friend:edge:uid-alice:ghost-${i}`, JSON.stringify({ since: i }));
    }
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenAlice, body: { uid: 'uid-carol' } });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('好友人數已達上限');

    // Malformed / unknown routes.
    r = await call(kv, 'POST', `${API}`, { as: tokenAlice, body: {} });
    expect(r.status).toBe(405);
    r = await call(kv, 'GET', `${API}/card`, { as: tokenAlice });
    expect(r.status).toBe(405);
    r = await call(kv, 'GET', `${API}/nope/nope`, { as: tokenAlice });
    expect(r.status).toBe(404);
    r = await call(kv, 'POST', `${API}/requests/accept`, { as: tokenAlice, body: [] });
    expect(r.status).toBe(400);

    // Nudge retention: only the newest 30 stay, and the oldest are pruned.
    const kv2 = new MockKV();
    await overview(kv2, tokenAlice);
    await overview(kv2, tokenBob);
    await kv2.put('friend:edge:uid-alice:uid-bob', JSON.stringify({ since: 1 }));
    await kv2.put('friend:edge:uid-bob:uid-alice', JSON.stringify({ since: 1 }));
    for (let i = 0; i < 31; i++) {
      const ts = String(1700000000000 + i * 1000);
      const id = `${ts}-old${String(i).padStart(5, '0')}`;
      await kv2.put(
        `friend:nudge:uid-bob:${id}`,
        JSON.stringify({
          id,
          fromUid: 'uid-alice',
          toUid: 'uid-bob',
          fromName: 'Alice',
          message: `舊提醒 ${i}`,
          createdAt: Number(ts),
          read: true,
        }),
      );
    }
    r = await call(kv2, 'POST', `${API}/nudges`, { as: tokenAlice, body: { toUid: 'uid-bob', message: '最新提醒' } });
    expect(r.status).toBe(201);
    const newestId = r.data.nudge.id as string;
    const b2 = await overview(kv2, tokenBob);
    expect(b2.nudges).toHaveLength(30);
    expect(b2.nudges.some((n) => n.id === '1700000000000-old00000')).toBe(false);
    expect(b2.nudges.some((n) => n.id === newestId)).toBe(true);
    expect(b2.unread).toBe(1);
  });
});
