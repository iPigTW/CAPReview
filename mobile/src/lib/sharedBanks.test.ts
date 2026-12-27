import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

import {
  defaultState,
  mergeLoadedState,
  saveCustomQuestionIn,
  type CustomQuestionInput,
} from './core';
import {
  cleanSharedQuestion,
  filterSharedBanks,
  normalizeSharedDraft,
  sharedBankImportInputs,
  sharedQuestionImportKey,
  sharedQuestionsFromCustom,
  validateSharedDraft,
  type SharedBankPack,
  type SharedBankSummary,
} from './sharedBanks';
// @ts-expect-error JS Pages Function (no type declarations)
import { onRequest } from '../../functions/api/shared-banks/[[path]].js';
// @ts-expect-error JS Pages Function (no type declarations)
import { onRequest as adminOnRequest } from '../../functions/api/admin/shared-banks/[[path]].js';
// @ts-expect-error JS Pages Function (no type declarations)
import { onRequest as adminMeOnRequest } from '../../functions/api/admin/me.js';
// @ts-expect-error JS helper (no type declarations)
import { clearAuthCaches } from '../../functions/_lib/auth.js';

const NOW = new Date(2026, 11, 25, 12, 0, 0);

const q1 = {
  subjectId: 'math',
  topic: '七上 一元一次方程式',
  question: '解 2x + 3 = 11，x = ?',
  options: ['2', '3', '4', '5'],
  answer: 2,
  explanation: '2x = 8，x = 4。',
};
const q2 = {
  subjectId: 'english',
  topic: '現在完成式',
  question: 'She ___ her homework already.',
  options: ['finish', 'finishes', 'has finished', 'finished'],
  answer: 2,
  explanation: 'already 搭配現在完成式 has finished。',
};

const draft = { title: '會考數學精選', description: '適合九年級複習', author: '小明', questions: [q1] };

describe('shared bank pure helpers', () => {
  test('cleanSharedQuestion validates and trims each field', () => {
    expect(cleanSharedQuestion(q1)).toEqual(q1);
    expect(cleanSharedQuestion({ ...q1, question: '  ' })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, subjectId: 'nope' })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, options: ['a', 'b', 'c'] })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, options: ['a', '', 'c', 'd'] })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, answer: 4 })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, answer: 1.5 })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, answer: '2' })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, question: 'x'.repeat(1501) })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, explanation: 'x'.repeat(1201) })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, topic: 'x'.repeat(121) })).toBeNull();
    expect(cleanSharedQuestion({ ...q1, options: ['a', 'b', 'c', 'x'.repeat(301)] })).toBeNull();
    expect(cleanSharedQuestion(null)).toBeNull();
    // Control characters are stripped before trimming.
    expect(cleanSharedQuestion({ ...q1, question: '\u0001 題目 \u0007' })?.question).toBe('題目');
  });

  test('validateSharedDraft / normalizeSharedDraft enforce limits and defaults', () => {
    const valid = { title: ' 會考數學精選 ', description: ' 說明 ', author: '', questions: [q1, q2] };
    expect(validateSharedDraft(valid)).toBeNull();
    expect(normalizeSharedDraft(valid)).toEqual({
      title: '會考數學精選',
      description: '說明',
      author: '匿名同學',
      questions: [q1, q2],
    });
    expect(validateSharedDraft({ ...valid, title: '   ' })).toBe('請填寫題庫名稱');
    expect(validateSharedDraft({ ...valid, title: 'x'.repeat(61) })).toBe('題庫名稱最多 60 字');
    expect(validateSharedDraft({ ...valid, author: 'x'.repeat(31) })).toBe('作者名稱最多 30 字');
    expect(validateSharedDraft({ ...valid, description: 'x'.repeat(301) })).toBe('題庫說明最多 300 字');
    expect(validateSharedDraft({ ...valid, questions: [] })).toBe('題庫至少需要 1 道題目');
    expect(validateSharedDraft({ ...valid, questions: Array.from({ length: 101 }, () => q1) })).toBe('題庫最多分享 100 道題目');
    expect(validateSharedDraft({ ...valid, questions: [{ ...q1, options: ['1', '2'] }] })).toContain('題目格式不正確');
    expect(normalizeSharedDraft({ ...valid, questions: [] })).toBeNull();
  });

  test('sharedQuestionsFromCustom excludes soft-deleted questions', () => {
    let s = defaultState();
    const input: CustomQuestionInput = { ...q1, source: 'manual' };
    s = saveCustomQuestionIn(s, { ...input, id: 'a' }, NOW);
    s = saveCustomQuestionIn(s, { ...input, id: 'b', question: '第二題' }, NOW);
    const list = s.customQuestions.map((q) => (q.id === 'b' ? { ...q, deleted: true } : q));
    expect(sharedQuestionsFromCustom(list)).toEqual([q1]);
    expect(sharedQuestionsFromCustom(undefined)).toEqual([]);
    // Local deck classification is not part of the online shared-question schema.
    expect('bank' in sharedQuestionsFromCustom(s.customQuestions)[0]).toBe(false);
    expect(sharedQuestionsFromCustom([{ ...s.customQuestions[0], bank: '數學複習' }])[0]).toEqual(q1);
  });

  test('sharedBankImportInputs creates tagged inputs, validates, and skips duplicates', () => {
    const existing = saveCustomQuestionIn(defaultState(), { ...q1, id: 'local1' }, NOW).customQuestions;
    const pack: Pick<SharedBankPack, 'title' | 'questions'> = {
      title: '同學的題庫',
      questions: [
        q1, // duplicate of existing (same content)
        q2,
        { ...q2, question: '' }, // invalid
        { ...q2, subjectId: 'bad' }, // invalid
        { ...q1, question: '新題目', source: undefined } as unknown as SharedBankPack['questions'][number],
      ],
    };
    const first = sharedBankImportInputs(pack, existing);
    expect(first.inputs).toHaveLength(2);
    expect(first.skipped).toBe(3);
    expect(first.inputs[0]).toEqual({
      ...q2,
      source: 'shared',
      sourceTitle: '同學的題庫',
      bank: '同學的題庫',
    });
    expect(first.inputs[1]).toMatchObject({
      question: '新題目',
      source: 'shared',
      sourceTitle: '同學的題庫',
      bank: '同學的題庫',
    });
    expect(first.inputs.some((q) => q.question === q1.question)).toBe(false);

    // Importing the same pack again into a state that already has q1 + the imported inputs yields nothing new.
    let s = saveCustomQuestionIn(defaultState(), { ...q1, id: 'local1' }, NOW);
    for (const input of first.inputs) s = saveCustomQuestionIn(s, { ...input, id: undefined }, NOW);
    expect(s.customQuestions.filter((q) => q.id !== 'local1').every((q) => q.source === 'shared' && q.sourceTitle === '同學的題庫')).toBe(true);
    const second = sharedBankImportInputs({ title: pack.title, questions: [q1, q2] }, s.customQuestions);
    expect(second.inputs).toHaveLength(0);
    expect(second.skipped).toBe(2);
    expect(sharedQuestionImportKey(q1)).toBe(sharedQuestionImportKey({ ...q1 }));
    expect(sharedQuestionImportKey(q1)).not.toBe(sharedQuestionImportKey({ ...q1, options: ['2', '4', '3', '5'] }));
  });

  test('normalizeCustomQuestions round-trips imported shared questions', () => {
    const imported = saveCustomQuestionIn(
      defaultState(),
      { ...q2, id: 'imp1', source: 'shared', sourceTitle: '同學的題庫' },
      NOW,
    ).customQuestions[0];
    expect(imported).toMatchObject({ source: 'shared', sourceTitle: '同學的題庫', model: '' });
    expect(mergeLoadedState({ customQuestions: [imported] }).customQuestions[0]).toEqual(imported);
    // Existing manual and AI shapes have no sourceTitle.
    const manual = saveCustomQuestionIn(defaultState(), { ...q2, id: 'm1' }, NOW).customQuestions[0];
    expect('sourceTitle' in manual).toBe(false);
    const ai = saveCustomQuestionIn(defaultState(), { ...q2, id: 'a1', source: 'ai', model: 'm' }, NOW).customQuestions[0];
    expect('sourceTitle' in ai).toBe(false);
    // Missing/blank sourceTitle falls back.
    const fallback = saveCustomQuestionIn(defaultState(), { ...q2, id: 's1', source: 'shared', sourceTitle: '   ' }, NOW).customQuestions[0];
    expect(fallback.sourceTitle).toBe('共享題庫');
  });

  test('filterSharedBanks filters by subject and multi-token query, sorted newest first', () => {
    const mk = (id: string, title: string, author: string, subjectIds: string[], updatedAt: number): SharedBankSummary => ({
      id,
      title,
      description: '給會考複習的說明',
      author,
      questionCount: 3,
      subjectIds,
      createdAt: updatedAt,
      updatedAt,
    });
    const banks = [
      mk('aaaaaaaaaaaaaaaa', '數學高頻題', '小明', ['math'], 100),
      mk('bbbbbbbbbbbbbbbb', '英文文法整理', '小華', ['english'], 300),
      mk('cccccccccccccccc', '自然總複習', '小明', ['biology', 'physicochem'], 200),
    ];
    expect(filterSharedBanks(banks, {}).map((b) => b.id)).toEqual([
      'bbbbbbbbbbbbbbbb',
      'cccccccccccccccc',
      'aaaaaaaaaaaaaaaa',
    ]);
    expect(filterSharedBanks(banks, { subjectId: 'english' }).map((b) => b.id)).toEqual(['bbbbbbbbbbbbbbbb']);
    expect(filterSharedBanks(banks, { subjectId: 'biology' }).map((b) => b.id)).toEqual(['cccccccccccccccc']);
    expect(filterSharedBanks(banks, { query: '小明 數學' }).map((b) => b.id)).toEqual(['aaaaaaaaaaaaaaaa']);
    expect(filterSharedBanks(banks, { query: '會考 自然' }).map((b) => b.id)).toEqual(['cccccccccccccccc']);
    expect(filterSharedBanks(banks, { query: 'no-match' })).toEqual([]);
    expect(filterSharedBanks(banks, { subjectId: 'all', query: '英文' }).map((b) => b.id)).toEqual(['bbbbbbbbbbbbbbbb']);
  });
});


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
  async list(opts?: { prefix?: string; limit?: number }): Promise<{ keys: { name: string; metadata?: Record<string, unknown> }[] }> {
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
const ADMIN_KEY = 'super-secret-admin-key-for-tests';
const realFetch = globalThis.fetch;
let privateKey: CryptoKey;
let publicJwk: Record<string, unknown>;
const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
const enc = (value: unknown) => b64url(new TextEncoder().encode(JSON.stringify(value)));

async function signJwt(payload: Record<string, unknown> = {}, opts: { kid?: string; alg?: string; wrongKey?: boolean } = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: opts.alg ?? 'RS256', typ: 'JWT', kid: opts.kid ?? 'test-key-1' };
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
  let key = privateKey;
  if (opts.wrongKey) {
    const other = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    );
    key = other.privateKey;
  }
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${b64url(new Uint8Array(sig))}`;
}

const ALICE = { sub: 'uid-alice', user_id: 'uid-alice', email: 'alice@example.com', name: 'Alice' };
const BOB = { sub: 'uid-bob', user_id: 'uid-bob', email: 'bob@example.com', name: 'Bob' };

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
    const url = String(input);
    if (url.includes('securetoken@system.gserviceaccount.com')) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return realFetch(input);
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

function makeCtx(
  kv: MockKV | null,
  method: string,
  path: string,
  opts: { body?: unknown; raw?: string; token?: string; adminKey?: string; withAdminKey?: boolean } = {},
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.adminKey !== undefined) headers['X-Admin-Key'] = opts.adminKey;
  const body = opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined);
  const request = new Request(`https://capreview.pages.dev${path}`, { method, headers, body });
  const env: Record<string, unknown> = { FIREBASE_PROJECT_ID: PROJECT_ID };
  if (kv) env.SHARED_BANKS = kv;
  if (opts.withAdminKey !== false) env.ADMIN_KEY = ADMIN_KEY;
  return { request, env, params: {} };
}

async function callPublic(
  kv: MockKV | null,
  method: string,
  path: string,
  opts: { body?: unknown; raw?: string; token?: string } = {},
) {
  const res: Response = await onRequest(makeCtx(kv, method, path, opts));
  const text = await res.text();
  return { status: res.status, text, data: text ? JSON.parse(text) : null, headers: res.headers };
}

async function callAdmin(
  kv: MockKV | null,
  method: string,
  path: string,
  opts: { body?: unknown; token?: string; adminKey?: string; withAdminKey?: boolean } = {},
) {
  const res: Response = await adminOnRequest(makeCtx(kv, method, path, opts));
  const text = await res.text();
  return { status: res.status, text, data: text ? JSON.parse(text) : null, headers: res.headers };
}

async function callAdminMe(
  kv: MockKV | null,
  opts: { token?: string } = {},
) {
  const res: Response = await adminMeOnRequest(makeCtx(kv, 'GET', '/api/admin/me', opts));
  const text = await res.text();
  return { status: res.status, text, data: text ? JSON.parse(text) : null, headers: res.headers };
}

describe('shared-banks Pages Function API (Firebase login)', () => {
  test('OPTIONS returns CORS preflight allowing Authorization', async () => {
    const res = await callPublic(new MockKV(), 'OPTIONS', '/api/shared-banks');
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });

  test('upload requires a valid Firebase ID token (missing / malformed / wrong key / wrong claims)', async () => {
    const kv = new MockKV();
    const draft = { title: '會考數學精選', description: '適合九年級', author: '小明', questions: [q1] };
    let r = await callPublic(kv, 'POST', '/api/shared-banks', { body: draft });
    expect(r.status).toBe(401);
    expect(r.data.error).toContain('請先登入');
    expect(kv.store.size).toBe(0);

    for (const bad of ['not-a-jwt', 'a.b.c']) {
      r = await callPublic(kv, 'POST', '/api/shared-banks', { body: draft, token: bad });
      expect(r.status).toBe(401);
    }
    const now = Math.floor(Date.now() / 1000);
    const badTokens = [
      await signJwt({}, { wrongKey: true }),
      await signJwt({ aud: 'other-project' }),
      await signJwt({ iss: 'https://securetoken.google.com/other-project' }),
      await signJwt({ exp: now - 10 }),
      await signJwt({ iat: now + 3600 }),
      await signJwt({ sub: '', user_id: '' }),
      await signJwt({}, { kid: 'unknown-kid' }),
      await signJwt({}, { alg: 'HS256' }),
    ];
    for (const token of badTokens) {
      r = await callPublic(kv, 'POST', '/api/shared-banks', { body: draft, token });
      expect(r.status).toBe(401);
    }
    expect(kv.store.size).toBe(0);

    // A valid token passes auth; body validation still runs.
    const goodToken = await signJwt(ALICE);
    r = await callPublic(kv, 'POST', '/api/shared-banks', { token: goodToken, body: { ...draft, questions: [] } });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('題庫至少需要 1 道題目');
    r = await callPublic(kv, 'POST', '/api/shared-banks', { token: goodToken, raw: 'not-json' });
    expect(r.status).toBe(400);
    expect(r.data.error).toContain('JSON');
    r = await callPublic(kv, 'POST', '/api/shared-banks', { token: goodToken, raw: JSON.stringify({ ...draft, pad: 'a'.repeat(310 * 1024) }) });
    expect(r.status).toBe(413);
    r = await callPublic(kv, 'POST', '/api/shared-banks', { token: goodToken, body: { ...draft, description: '說明'.repeat(200) } });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('題庫說明最多 300 字');
    r = await callPublic(kv, 'POST', '/api/shared-banks', { token: goodToken, body: { ...draft, title: 'x'.repeat(61) } });
    expect(r.status).toBe(400);
    expect(r.data.error).toBe('題庫名稱最多 60 字');
  });

  test('create stores owner uid/email from token, defaults author to Google name and hides private fields', async () => {
    const kv = new MockKV();
    const aliceToken = await signJwt(ALICE);
    const created = await callPublic(kv, 'POST', '/api/shared-banks', {
      token: aliceToken,
      body: { ...draft, author: '  ' },
    });
    expect(created.status).toBe(201);
    const bank = created.data.bank;
    expect(bank).toMatchObject({
      title: '會考數學精選',
      description: '適合九年級複習',
      author: 'Alice',
      questionCount: 1,
      subjectIds: ['math'],
      mine: true,
    });
    expect(bank.id).toMatch(/^[a-f0-9]{16}$/);
    expect(created.text).not.toContain('ownerUid');
    expect(created.text).not.toContain('ownerEmail');
    expect(created.text).not.toContain('alice@example.com');
    expect(created.text).not.toContain(aliceToken);
    expect(Array.isArray(bank.questions)).toBe(false);

    const stored = JSON.parse(kv.store.get(`bank:${bank.id}`)!.value);
    expect(stored).toMatchObject({
      ownerUid: 'uid-alice',
      ownerEmail: 'alice@example.com',
      ownerName: 'Alice',
      status: 'active',
      author: 'Alice',
      questionCount: 1,
    });
    expect(stored.ownerHash).toBeUndefined();
    const meta = kv.store.get(`bank:${bank.id}`)!.metadata!;
    expect(meta.ownerUid).toBe('uid-alice');
    expect(meta.status).toBe('active');
    expect(meta.ownerEmail).toBeUndefined();
    expect(meta.author).toBe('Alice');
  });

  test('metadata stays under KV 1024-byte limit even for maximum-length fields', async () => {
    const kv = new MockKV();
    const token = await signJwt({ sub: 'u'.repeat(128), user_id: 'u'.repeat(128) });
    const many = Array.from({ length: 9 }, (_, i) => ({
      ...q1,
      subjectId: ['chinese', 'english', 'math', 'history', 'geography', 'civics', 'biology', 'physicochem', 'geoscience'][i],
    }));
    const created = await callPublic(kv, 'POST', '/api/shared-banks', {
      token,
      body: {
        title: '題'.repeat(60),
        description: '說'.repeat(300),
        author: '作'.repeat(30),
        questions: many,
      },
    });
    expect(created.status).toBe(201);
    const id = created.data.bank.id;
    const meta = kv.store.get(`bank:${id}`)!.metadata!;
    const bytes = new TextEncoder().encode(JSON.stringify(meta)).length;
    expect(bytes).toBeLessThanOrEqual(1024);
    expect(String(meta.description).length).toBe(90);
    const got = await callPublic(kv, 'GET', `/api/shared-banks/${id}`);
    expect(got.data.bank.description).toBe('說'.repeat(300));
    expect(got.data.bank.author).toBe('作'.repeat(30));
  });

  test('list/detail are public; optional token marks mine; hidden packs are excluded publicly', async () => {
    const kv = new MockKV();
    const aliceToken = await signJwt(ALICE);
    const bobToken = await signJwt(BOB);
    const a = await callPublic(kv, 'POST', '/api/shared-banks', { token: aliceToken, body: draft });
    const b = await callPublic(kv, 'POST', '/api/shared-banks', {
      token: bobToken,
      body: { title: '英文文法整理', description: '小華的題庫', author: '小華', questions: [q2] },
    });
    const aId = a.data.bank.id;
    const bId = b.data.bank.id;

    let list = await callPublic(kv, 'GET', '/api/shared-banks');
    expect(list.status).toBe(200);
    expect(list.data.total).toBe(2);
    expect(list.data.banks.every((x: { mine?: boolean }) => x.mine === false)).toBe(true);
    expect(list.text).not.toContain('ownerUid');
    expect(list.text).not.toContain('ownerEmail');
    expect(list.text).not.toContain('alice@example.com');
    expect(list.text).not.toContain('解 2x + 3 = 11');

    list = await callPublic(kv, 'GET', '/api/shared-banks', { token: aliceToken });
    expect(list.data.banks.find((x: { id: string }) => x.id === aId).mine).toBe(true);
    expect(list.data.banks.find((x: { id: string }) => x.id === bId).mine).toBe(false);
    list = await callPublic(kv, 'GET', '/api/shared-banks', { token: bobToken });
    expect(list.data.banks.find((x: { id: string }) => x.id === bId).mine).toBe(true);
    expect(list.data.banks.find((x: { id: string }) => x.id === aId).mine).toBe(false);
    // Invalid token on list fails instead of silently treating as anonymous.
    expect((await callPublic(kv, 'GET', '/api/shared-banks', { token: 'bad' })).status).toBe(401);

    const got = await callPublic(kv, 'GET', `/api/shared-banks/${aId}`);
    expect(got.status).toBe(200);
    expect(got.data.bank.questions).toEqual([q1]);
    expect(got.text).not.toContain('ownerUid');
    expect(got.text).not.toContain('alice@example.com');
    expect((await callPublic(kv, 'GET', '/api/shared-banks/ffffffffffffffff')).status).toBe(404);
    expect((await callPublic(kv, 'GET', '/api/shared-banks/not-an-id')).status).toBe(404);

    // Hide B directly in KV (simulating an admin action) → excluded from public list/detail.
    const storedB = JSON.parse(kv.store.get(`bank:${bId}`)!.value);
    storedB.status = 'hidden';
    kv.store.set(`bank:${bId}`, { value: JSON.stringify(storedB), metadata: { ...kv.store.get(`bank:${bId}`)!.metadata, status: 'hidden' } });
    list = await callPublic(kv, 'GET', '/api/shared-banks', { token: bobToken });
    expect(list.data.banks.map((x: { id: string }) => x.id)).toEqual([aId]);
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${bId}`)).status).toBe(404);
  });

  test('update/delete only allowed for the owning Google account; ownership is uid-based', async () => {
    const kv = new MockKV();
    const aliceToken = await signJwt(ALICE);
    const bobToken = await signJwt(BOB);
    const created = await callPublic(kv, 'POST', '/api/shared-banks', { token: aliceToken, body: draft });
    const id = created.data.bank.id;
    const updatedDraft = {
      ...draft,
      title: '會考數學精選（更新）',
      description: '更新說明',
      author: 'Alice 2',
      questions: [q1, { ...q1, question: '第二題：3x = 9，x = ?' }],
    };

    // No login → 401; another account → 403; owner → 200.
    expect((await callPublic(kv, 'PUT', `/api/shared-banks/${id}`, { body: updatedDraft })).status).toBe(401);
    expect((await callPublic(kv, 'DELETE', `/api/shared-banks/${id}`)).status).toBe(401);
    expect((await callPublic(kv, 'PUT', `/api/shared-banks/${id}`, { token: bobToken, body: updatedDraft })).status).toBe(403);
    expect((await callPublic(kv, 'DELETE', `/api/shared-banks/${id}`, { token: bobToken })).status).toBe(403);
    expect((await callPublic(kv, 'PUT', `/api/shared-banks/${id}`, { token: aliceToken, body: { ...updatedDraft, questions: [] } })).status).toBe(400);
    expect((await callPublic(kv, 'PUT', '/api/shared-banks/ffffffffffffffff', { token: aliceToken, body: updatedDraft })).status).toBe(404);

    const updated = await callPublic(kv, 'PUT', `/api/shared-banks/${id}`, { token: aliceToken, body: updatedDraft });
    expect(updated.status).toBe(200);
    expect(updated.data.bank).toMatchObject({
      id,
      title: '會考數學精選（更新）',
      author: 'Alice 2',
      questionCount: 2,
      createdAt: created.data.bank.createdAt,
      mine: true,
    });
    const stored = JSON.parse(kv.store.get(`bank:${id}`)!.value);
    expect(stored.ownerUid).toBe('uid-alice');
    expect(stored.ownerEmail).toBe('alice@example.com');
    expect(stored.status).toBe('active');
    const got = await callPublic(kv, 'GET', `/api/shared-banks/${id}`);
    expect(got.data.bank.questions).toHaveLength(2);
    expect(got.data.bank.questions[1].question).toBe('第二題：3x = 9，x = ?');

    // A different login token for the same uid (e.g. display name/email changed) still owns the pack.
    const aliceRenamed = await signJwt({ sub: 'uid-alice', user_id: 'uid-alice', email: 'alice-new@example.com', name: 'Alice New' });
    const renamed = await callPublic(kv, 'PUT', `/api/shared-banks/${id}`, { token: aliceRenamed, body: { ...updatedDraft, title: '改名後更新' } });
    expect(renamed.status).toBe(200);
    expect(JSON.parse(kv.store.get(`bank:${id}`)!.value).ownerEmail).toBe('alice-new@example.com');

    // Owner deletes; subsequent delete/get are 404; unrelated accounts still get 403 on missing? no pack → 404 after auth.
    const del = await callPublic(kv, 'DELETE', `/api/shared-banks/${id}`, { token: aliceToken });
    expect(del.status).toBe(200);
    expect(del.data).toEqual({ ok: true });
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${id}`)).status).toBe(404);
    expect((await callPublic(kv, 'DELETE', `/api/shared-banks/${id}`, { token: aliceToken })).status).toBe(404);
    expect((await callPublic(kv, 'PATCH', `/api/shared-banks/${id}`, { token: aliceToken, body: draft })).status).toBe(405);
  });

  test('legacy anonymous packs (no ownerUid) cannot be edited or deleted via public API', async () => {
    const kv = new MockKV();
    const legacy = {
      id: 'ffffffffffffffff',
      title: '舊匿名題庫',
      description: '',
      author: '匿名',
      subjectIds: ['math'],
      questions: [q1],
      questionCount: 1,
      createdAt: 1,
      updatedAt: 1,
      ownerHash: 'legacy-hash',
      status: 'active',
    };
    kv.store.set(`bank:${legacy.id}`, { value: JSON.stringify(legacy), metadata: { title: legacy.title, description: '', author: legacy.author, subjectIds: ['math'], questionCount: 1, createdAt: 1, updatedAt: 1, ownerUid: '', status: 'active' } });
    const token = await signJwt(ALICE);
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${legacy.id}`)).status).toBe(200);
    expect((await callPublic(kv, 'PUT', `/api/shared-banks/${legacy.id}`, { token, body: draft })).status).toBe(403);
    expect((await callPublic(kv, 'DELETE', `/api/shared-banks/${legacy.id}`, { token })).status).toBe(403);
  });
});

describe('admin shared-bank moderation API', () => {
  async function seed(): Promise<{ kv: MockKV; aliceId: string; bobId: string; hiddenId: string }> {
    const kv = new MockKV();
    const aliceToken = await signJwt(ALICE);
    const bobToken = await signJwt(BOB);
    const alice = await callPublic(kv, 'POST', '/api/shared-banks', { token: aliceToken, body: draft });
    const bob = await callPublic(kv, 'POST', '/api/shared-banks', {
      token: bobToken,
      body: { title: '英文文法整理', description: '小華的題庫', author: '小華', questions: [q2, { ...q2, question: '第二題英文' }] },
    });
    const hidden = await callPublic(kv, 'POST', '/api/shared-banks', {
      token: aliceToken,
      body: { title: '待審核題庫', description: '準備隱藏', author: 'Alice', questions: [q1] },
    });
    return { kv, aliceId: alice.data.bank.id, bobId: bob.data.bank.id, hiddenId: hidden.data.bank.id };
  }

  test('admin key is required and ADMIN_KEY must be configured', async () => {
    const { kv } = await seed();
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks')).status).toBe(401);
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { adminKey: 'wrong' })).status).toBe(401);
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { adminKey: '' })).status).toBe(401);
    const noSecret = await callAdmin(kv, 'GET', '/api/admin/shared-banks', { adminKey: ADMIN_KEY, withAdminKey: false });
    expect(noSecret.status).toBe(503);
    expect(noSecret.data.error).toContain('管理員金鑰');
    const publicNoKv = await callPublic(null, 'GET', '/api/shared-banks');
    expect(publicNoKv.status).toBe(503);
    const adminNoKv = await callAdmin(null, 'GET', '/api/admin/shared-banks', { adminKey: ADMIN_KEY });
    expect(adminNoKv.status).toBe(503);
    const preflight = await callAdmin(kv, 'OPTIONS', '/api/admin/shared-banks');
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('X-Admin-Key');
    expect(preflight.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });

  test('Bearer token admin auth reads admin emails/UIDs from KV (no hardcoded email)', async () => {
    const { kv, hiddenId } = await seed();
    const adminToken = await signJwt({
      sub: 'uid-admin',
      user_id: 'uid-admin',
      email: 'admin@example.com',
      email_verified: true,
      name: 'Admin',
    });
    const unverifiedAdminToken = await signJwt({
      sub: 'uid-admin-unverified',
      user_id: 'uid-admin-unverified',
      email: 'admin@example.com',
      email_verified: false,
      name: 'Admin',
    });
    const nonAdminToken = await signJwt({
      sub: 'uid-alice',
      user_id: 'uid-alice',
      email: 'alice@example.com',
      email_verified: true,
      name: 'Alice',
    });

    // No admin is authorized until the KV allow-list is configured.
    expect((await callAdminMe(kv, { token: adminToken })).data).toEqual({ admin: false });
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: adminToken, withAdminKey: false })).status).toBe(403);
    expect((await callAdminMe(null, { token: adminToken })).data).toEqual({ admin: false });

    // Token checks on /api/admin/me.
    expect((await callAdminMe(kv)).status).toBe(401);
    expect((await callAdminMe(kv, { token: 'bad-token' })).status).toBe(401);
    expect((await callAdminMe(kv, { token: nonAdminToken })).data).toEqual({ admin: false });
    expect((await callAdminMe(kv, { token: unverifiedAdminToken })).data).toEqual({ admin: false });
    const pre = await adminMeOnRequest(makeCtx(kv, 'OPTIONS', '/api/admin/me'));
    expect(pre.status).toBe(204);
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');

    // Store the admin email list in KV as a JSON array (case-insensitive).
    await kv.put('admin:emails', JSON.stringify([' Admin@Example.com ', 'second@example.com']));
    expect((await callAdminMe(kv, { token: adminToken })).data).toEqual({ admin: true });
    expect((await callAdminMe(kv, { token: nonAdminToken })).data).toEqual({ admin: false });
    expect((await callAdminMe(kv, { token: unverifiedAdminToken })).data).toEqual({ admin: false });

    // Admin API accepts the Bearer token even when ADMIN_KEY is not configured.
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: 'bad-token', withAdminKey: false })).status).toBe(401);
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: nonAdminToken, withAdminKey: false })).status).toBe(403);
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: unverifiedAdminToken, withAdminKey: false })).status).toBe(403);
    const list = await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: adminToken, withAdminKey: false });
    expect(list.status).toBe(200);
    expect(list.data.stats.total).toBe(3);

    const patched = await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${hiddenId}`, {
      token: adminToken,
      withAdminKey: false,
      body: { status: 'hidden' },
    });
    expect(patched.status).toBe(200);
    expect(patched.data.bank.status).toBe('hidden');

    // Comma-separated KV values also work.
    await kv.put('admin:emails', 'admin@example.com, second@example.com');
    expect((await callAdminMe(kv, { token: adminToken })).data).toEqual({ admin: true });

    // Optional UID allow-list from KV; unverified emails are still rejected.
    await kv.delete('admin:emails');
    await kv.put('admin:uids', 'uid-admin, uid-other');
    expect((await callAdminMe(kv, { token: adminToken })).data).toEqual({ admin: true });
    expect((await callAdminMe(kv, { token: unverifiedAdminToken })).data).toEqual({ admin: false });
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: unverifiedAdminToken, withAdminKey: false })).status).toBe(403);

    // Removing the KV config revokes admin access immediately.
    await kv.delete('admin:uids');
    expect((await callAdminMe(kv, { token: adminToken })).data).toEqual({ admin: false });
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks', { token: adminToken, withAdminKey: false })).status).toBe(403);
  });

  test('list includes hidden packs, owners and accurate stats', async () => {
    const { kv, aliceId, bobId, hiddenId } = await seed();
    // Hide one pack via admin PATCH, then verify list/stats.
    let r = await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${hiddenId}`, { adminKey: ADMIN_KEY, body: { status: 'hidden' } });
    expect(r.status).toBe(200);
    expect(r.data.bank.status).toBe('hidden');
    expect(r.data.bank.questions).toHaveLength(1);
    r = await callAdmin(kv, 'GET', '/api/admin/shared-banks', { adminKey: ADMIN_KEY });
    expect(r.status).toBe(200);
    expect(r.data.stats).toEqual({ total: 3, active: 2, hidden: 1, totalQuestions: 4, owners: 2 });
    expect(r.data.banks).toHaveLength(3);
    expect(r.data.banks.every((b: { questions?: unknown }) => b.questions === undefined)).toBe(true);
    const byId = Object.fromEntries(r.data.banks.map((b: { id: string }) => [b.id, b]));
    expect(byId[aliceId]).toMatchObject({ title: '會考數學精選', ownerUid: 'uid-alice', ownerEmail: 'alice@example.com', ownerName: 'Alice', status: 'active', questionCount: 1 });
    expect(byId[bobId]).toMatchObject({ ownerUid: 'uid-bob', ownerEmail: 'bob@example.com', status: 'active', questionCount: 2 });
    expect(byId[hiddenId]).toMatchObject({ status: 'hidden', ownerEmail: 'alice@example.com' });
    // Hidden pack is not visible publicly, but admin detail still returns it.
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${hiddenId}`)).status).toBe(404);
    const detail = await callAdmin(kv, 'GET', `/api/admin/shared-banks/${hiddenId}`, { adminKey: ADMIN_KEY });
    expect(detail.status).toBe(200);
    expect(detail.data.bank).toMatchObject({ id: hiddenId, status: 'hidden', ownerEmail: 'alice@example.com', ownerUid: 'uid-alice' });
    expect(detail.data.bank.questions).toEqual([q1]);
    expect((await callAdmin(kv, 'GET', '/api/admin/shared-banks/ffffffffffffffff', { adminKey: ADMIN_KEY })).status).toBe(404);
  });

  test('hide / restore / delete via admin and invalid actions', async () => {
    const { kv, aliceId, bobId, hiddenId } = await seed();
    // Invalid status / missing pack / method.
    expect((await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY, body: { status: 'deleted' } })).status).toBe(400);
    expect((await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY, body: {} })).status).toBe(400);
    expect((await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY, body: 'bad' })).status).toBe(400);
    expect((await callAdmin(kv, 'PATCH', '/api/admin/shared-banks/ffffffffffffffff', { adminKey: ADMIN_KEY, body: { status: 'hidden' } })).status).toBe(404);
    expect((await callAdmin(kv, 'POST', '/api/admin/shared-banks', { adminKey: ADMIN_KEY, body: {} })).status).toBe(405);
    expect((await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${bobId}`, { adminKey: 'wrong', body: { status: 'hidden' } })).status).toBe(401);

    // Hide Bob's pack: public list/detail/owner list all hide it; admin sees hidden.
    let r = await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY, body: { status: 'hidden' } });
    expect(r.status).toBe(200);
    expect(r.data.bank.status).toBe('hidden');
    let pub = await callPublic(kv, 'GET', '/api/shared-banks');
    expect(pub.data.banks.map((x: { id: string }) => x.id).sort()).toEqual([aliceId, hiddenId].sort());
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${bobId}`)).status).toBe(404);
    const bobToken = await signJwt(BOB);
    pub = await callPublic(kv, 'GET', '/api/shared-banks', { token: bobToken });
    expect(pub.data.banks.some((x: { id: string }) => x.id === bobId)).toBe(false);
    const metaAfterHide = kv.store.get(`bank:${bobId}`)!.metadata!;
    expect(metaAfterHide.status).toBe('hidden');

    // Restore: back in public list/detail.
    r = await callAdmin(kv, 'PATCH', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY, body: { status: 'active' } });
    expect(r.status).toBe(200);
    expect(r.data.bank.status).toBe('active');
    pub = await callPublic(kv, 'GET', '/api/shared-banks');
    expect(pub.data.banks.some((x: { id: string }) => x.id === bobId)).toBe(true);
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${bobId}`)).status).toBe(200);
    expect(kv.store.get(`bank:${bobId}`)!.metadata!.status).toBe('active');

    // Admin delete works without any user token; public list/stats update.
    expect((await callAdmin(kv, 'DELETE', `/api/admin/shared-banks/${bobId}`, { adminKey: 'wrong' })).status).toBe(401);
    const del = await callAdmin(kv, 'DELETE', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY });
    expect(del.status).toBe(200);
    expect(del.data).toEqual({ ok: true });
    expect((await callPublic(kv, 'GET', `/api/shared-banks/${bobId}`)).status).toBe(404);
    expect((await callAdmin(kv, 'DELETE', `/api/admin/shared-banks/${bobId}`, { adminKey: ADMIN_KEY })).status).toBe(404);
    const list = await callAdmin(kv, 'GET', '/api/admin/shared-banks', { adminKey: ADMIN_KEY });
    expect(list.data.stats.total).toBe(2);
    expect(list.data.stats.hidden).toBe(0);
    expect(list.data.stats.active).toBe(2);
    expect(list.data.stats.totalQuestions).toBe(2);
    expect(list.data.banks.map((b: { id: string }) => b.id).sort()).toEqual([aliceId, hiddenId].sort());
  });
});
