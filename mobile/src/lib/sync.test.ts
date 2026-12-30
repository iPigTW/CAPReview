import { describe, expect, test } from 'bun:test';

import {
  defaultState,
  deleteCustomQuestionIn,
  mergeLoadedState,
  saveCustomQuestionIn,
  savePlanTaskIn,
  type AppState,
  type CustomQuestionInput,
  type HistoryRecord,
} from './core';
import {
  SYNC_HISTORY_LIMIT,
  buildCloudDoc,
  emptySyncMeta,
  emptyTombstones,
  hasProgress,
  mergeCloudData,
  mergeLoadedSyncMeta,
  normalizeCloudDoc,
  recordBookmarkTombstone,
  recordWrongTombstones,
  stateFingerprint,
  toSyncedState,
  type CloudProgressDoc,
  type SyncMeta,
} from './sync';

function makeHistory(id: string, ts: number): HistoryRecord {
  return {
    id,
    ts,
    mode: 'practice',
    scopeLabel: '國語文',
    total: 2,
    correct: 2,
    durationSec: 12,
    vols: ['7-1'],
    subjectIds: ['chinese'],
    count: 2,
    wrong: [],
  };
}

function makeMeta(overrides: Partial<SyncMeta> = {}): SyncMeta {
  return { ...emptySyncMeta(), tombstones: emptyTombstones(), ...overrides };
}

function makeDoc(state: AppState, overrides: Partial<CloudProgressDoc> = {}): CloudProgressDoc {
  return {
    ...buildCloudDoc(state, makeMeta()),
    ...overrides,
  };
}

describe('sync helpers', () => {
  test('stateFingerprint ignores active session and key order', () => {
    const a = defaultState();
    a.studied = { 'chinese-7-1-1': 100, 'math-7-1-1': 200 };
    const b = defaultState();
    b.studied = { 'math-7-1-1': 200, 'chinese-7-1-1': 100 };
    b.session = {
      id: 'q1',
      mode: 'practice',
      scopeLabel: '國語文',
      vols: ['7-1'],
      subjectIds: ['chinese'],
      count: 2,
      startedAt: 123,
      finished: false,
      recordId: null,
      index: 0,
      items: [],
    };
    expect(stateFingerprint(a)).toBe(stateFingerprint(b));
    expect('session' in toSyncedState(b)).toBe(false);
  });

  test('hasProgress detects empty vs non-empty state', () => {
    const s = defaultState();
    expect(hasProgress(s)).toBe(false);
    s.bookmarks = { 'chinese-7-1-1': 1000 };
    expect(hasProgress(s)).toBe(true);
  });

  test('mergeLoadedSyncMeta handles malformed values gracefully', () => {
    expect(mergeLoadedSyncMeta(null)).toEqual(emptySyncMeta());
    const meta = mergeLoadedSyncMeta({
      updatedAt: 500,
      resetAt: 'bad',
      lastSyncedAt: 900,
      tombstones: { bookmarks: { a: 123, b: -5, c: 'x' }, wrong: { q1: 456 } },
    });
    expect(meta.updatedAt).toBe(500);
    expect(meta.resetAt).toBe(0);
    expect(meta.lastSyncedAt).toBe(900);
    expect(meta.tombstones).toEqual({ bookmarks: { a: 123 }, wrong: { q1: 456 } });
  });

  test('normalizeCloudDoc validates and normalizes remote payload', () => {
    expect(normalizeCloudDoc(null)).toBeNull();
    expect(normalizeCloudDoc({ v: 1 })).toBeNull();
    const doc = normalizeCloudDoc({
      updatedAt: 1000,
      resetAt: 200,
      state: { studied: { 'chinese-7-1-1': 500 } },
    });
    expect(doc).not.toBeNull();
    expect(doc!.updatedAt).toBe(1000);
    expect(doc!.resetAt).toBe(200);
    expect(doc!.state.studied).toEqual({ 'chinese-7-1-1': 500 });
    expect(doc!.state.history).toEqual([]);
  });
});

describe('mergeCloudData', () => {
  test('first sync with empty remote pushes local progress', () => {
    const local = defaultState();
    local.studied = { 'chinese-7-1-1': 1000 };
    const res = mergeCloudData(local, makeMeta({ updatedAt: 1000 }), null);
    expect(res.changedLocal).toBe(false);
    expect(res.shouldPush).toBe(true);
  });

  test('first sync with empty local and empty remote does not push', () => {
    const res = mergeCloudData(defaultState(), makeMeta(), null);
    expect(res.changedLocal).toBe(false);
    expect(res.shouldPush).toBe(false);
  });

  test('merges studied, bookmarks, qstats, days, streak, daily and history', () => {
    const local = defaultState();
    local.studied = { 'chinese-7-1-1': 100, 'math-7-1-1': 300 };
    local.bookmarks = { 'chinese-7-1-1': 500 };
    local.qstats = { 'chinese-7-1-1-q1': { ok: false, right: 0, wrong: 1 } };
    local.days = { '2026-12-22': { read: 2, answered: 3 } };
    local.streak = { current: 2, best: 5, lastDay: '2026-12-22' };
    local.daily = { date: '2026-12-23', read: 1, answered: 2, quizzes: 0, fixed: 1, chapters: { a: 1 } };
    local.history = [makeHistory('r1', 1000), makeHistory('r2', 2000)];
    local.lastChapter = 'chinese-7-1-1';
    local.session = {
      id: 'local-session',
      mode: 'mock',
      scopeLabel: '數學',
      vols: ['7-1'],
      subjectIds: ['math'],
      count: 5,
      startedAt: 999,
      finished: false,
      recordId: null,
      index: 1,
      items: [],
    };

    const remote = defaultState();
    remote.studied = { 'chinese-7-1-1': 80, 'english-7-1-1': 400 };
    remote.bookmarks = { 'english-7-1-1': 600 };
    remote.qstats = {
      'chinese-7-1-1-q1': { ok: true, right: 1, wrong: 1 },
      'english-7-1-1-q1': { ok: true, right: 2, wrong: 0 },
    };
    remote.days = { '2026-12-22': { read: 1, answered: 5 }, '2026-12-23': { read: 1, answered: 2 } };
    remote.streak = { current: 3, best: 4, lastDay: '2026-12-23' };
    remote.daily = { date: '2026-12-23', read: 2, answered: 1, quizzes: 1, fixed: 0, chapters: { b: 1 } };
    remote.history = [makeHistory('r2', 2000), makeHistory('r3', 3000)];
    remote.lastChapter = 'english-7-1-1';

    const res = mergeCloudData(
      local,
      makeMeta({ updatedAt: 1000 }),
      makeDoc(remote, { updatedAt: 2000 }),
    );

    expect(res.changedLocal).toBe(true);
    expect(res.shouldPush).toBe(true);
    expect(res.state.studied).toEqual({
      'chinese-7-1-1': 80, // earliest preserved
      'math-7-1-1': 300,
      'english-7-1-1': 400,
    });
    expect(res.state.bookmarks).toEqual({ 'chinese-7-1-1': 500, 'english-7-1-1': 600 });
    expect(res.state.qstats['chinese-7-1-1-q1']).toEqual({ ok: true, right: 1, wrong: 1 });
    expect(res.state.qstats['english-7-1-1-q1']).toEqual({ ok: true, right: 2, wrong: 0 });
    expect(res.state.days).toEqual({
      '2026-12-22': { read: 2, answered: 5 },
      '2026-12-23': { read: 1, answered: 2 },
    });
    expect(res.state.streak).toEqual({ current: 3, best: 5, lastDay: '2026-12-23' });
    expect(res.state.daily).toEqual({
      date: '2026-12-23',
      read: 2,
      answered: 2,
      quizzes: 1,
      fixed: 1,
      chapters: { a: 1, b: 1 },
    });
    expect(res.state.history.map((r) => r.id)).toEqual(['r3', 'r2', 'r1']);
    expect(res.state.lastChapter).toBe('english-7-1-1');
    // Local active quiz session is preserved intact.
    expect(res.state.session?.id).toBe('local-session');
  });

  test('tombstones prevent deleted bookmarks and cleared wrong items from resurrecting', () => {
    const local = defaultState();
    const localMeta = makeMeta({
      updatedAt: 2000,
      tombstones: {
        bookmarks: { 'chinese-7-1-1': 2000 },
        wrong: { 'chinese-7-1-1-q1': 2000 },
      },
    });

    const remote = defaultState();
    remote.bookmarks = { 'chinese-7-1-1': 1000, 'math-7-1-1': 1500 };
    remote.wrong = {
      'chinese-7-1-1-q1': { wrongCount: 1, lastWrongAt: 1000, chosen: 0 },
      'math-7-1-1-q1': { wrongCount: 2, lastWrongAt: 2500, chosen: 2 }, // newer than any tombstone
    };

    const res = mergeCloudData(local, localMeta, makeDoc(remote, { updatedAt: 1500 }));
    expect(res.state.bookmarks).toEqual({ 'math-7-1-1': 1500 });
    expect(Object.keys(res.state.wrong)).toEqual(['math-7-1-1-q1']);
    expect(res.shouldPush).toBe(true);
  });

  test('re-adding bookmark after tombstone wins over older deletion', () => {
    const local = defaultState();
    local.bookmarks = { 'chinese-7-1-1': 3000 };
    const tomb = recordBookmarkTombstone(emptyTombstones(), 'chinese-7-1-1', false, 3000);
    const remote = defaultState();
    const doc = makeDoc(remote, {
      updatedAt: 2000,
      tombstones: { bookmarks: { 'chinese-7-1-1': 2000 }, wrong: {} },
    });

    const res = mergeCloudData(local, makeMeta({ updatedAt: 3000, tombstones: tomb }), doc);
    expect(res.state.bookmarks).toEqual({ 'chinese-7-1-1': 3000 });
    expect(res.shouldPush).toBe(true);
  });

  test('recordWrongTombstones tracks cleared and re-added wrong entries', () => {
    const prev = { q1: { wrongCount: 1, lastWrongAt: 100, chosen: 0 } };
    const cleared = {};
    const t1 = recordWrongTombstones(emptyTombstones(), prev, cleared, 500);
    expect(t1.wrong).toEqual({ q1: 500 });

    const readded = { q1: { wrongCount: 1, lastWrongAt: 800, chosen: 1 } };
    const t2 = recordWrongTombstones(t1, cleared, readded, 800);
    expect(t2.wrong).toEqual({});
  });

  test('remote reset wipes older local data while preserving active session', () => {
    const local = defaultState();
    local.studied = { 'chinese-7-1-1': 1000 };
    local.bookmarks = { 'chinese-7-1-1': 1000 };
    local.session = {
      id: 'active',
      mode: 'practice',
      scopeLabel: '國語文',
      vols: ['7-1'],
      subjectIds: ['chinese'],
      count: 2,
      startedAt: 100,
      finished: false,
      recordId: null,
      index: 0,
      items: [],
    };
    const res = mergeCloudData(
      local,
      makeMeta({ updatedAt: 1000, resetAt: 0 }),
      makeDoc(defaultState(), { updatedAt: 2000, resetAt: 2000 }),
    );
    expect(res.changedLocal).toBe(true);
    expect(res.shouldPush).toBe(false);
    expect(res.state.studied).toEqual({});
    expect(res.state.bookmarks).toEqual({});
    expect(res.resetAt).toBe(2000);
    expect(res.state.session?.id).toBe('active');
  });

  test('local reset pushes clean state over older remote data', () => {
    const remote = defaultState();
    remote.studied = { 'chinese-7-1-1': 1000 };
    const res = mergeCloudData(
      defaultState(),
      makeMeta({ updatedAt: 3000, resetAt: 3000 }),
      makeDoc(remote, { updatedAt: 1000, resetAt: 0 }),
    );
    expect(res.changedLocal).toBe(false);
    expect(res.shouldPush).toBe(true);
    expect(res.state.studied).toEqual({});
  });

  test('history merge caps at SYNC_HISTORY_LIMIT newest entries', () => {
    const local = defaultState();
    local.history = Array.from({ length: 40 }, (_, i) => makeHistory(`l${i}`, 1000 + i));
    const remote = defaultState();
    remote.history = Array.from({ length: 40 }, (_, i) => makeHistory(`r${i}`, 2000 + i));
    const res = mergeCloudData(local, makeMeta({ updatedAt: 1 }), makeDoc(remote, { updatedAt: 2 }));
    expect(res.state.history.length).toBe(SYNC_HISTORY_LIMIT);
    expect(res.state.history[0].id).toBe('r39');
  });

  test('cloud docs use Firestore-safe object points for diagram polylines', () => {
    const s = saveCustomQuestionIn(
      defaultState(),
      {
        id: 'fig1',
        subjectId: 'math',
        question: '如圖，三角形面積是多少？',
        options: ['1', '2', '3', '4'],
        answer: 0,
        figure: {
          kind: 'diagram',
          width: 320,
          height: 200,
          elements: [
            { type: 'polyline', points: [[10, 20], [30, 40]], closed: true },
          ],
        } as never,
      },
      new Date(2026, 11, 25, 10, 0, 0),
    );
    const doc = buildCloudDoc(s, makeMeta({ updatedAt: 99 }));
    const figure = doc.state.customQuestions[0].figure!;
    expect(figure.elements[0]).toMatchObject({
      type: 'polyline',
      points: [{ x: 10, y: 20 }, { x: 30, y: 40 }],
    });
    const hasNestedArray = (value: unknown): boolean => {
      if (Array.isArray(value)) {
        return value.some((item) => Array.isArray(item) || hasNestedArray(item));
      }
      if (value && typeof value === 'object') {
        return Object.values(value as Record<string, unknown>).some(hasNestedArray);
      }
      return false;
    };
    expect(hasNestedArray(doc)).toBe(false);
    const roundTrip = normalizeCloudDoc(JSON.parse(JSON.stringify(doc)))!;
    expect(roundTrip.state.customQuestions[0].figure?.elements[0]).toMatchObject({
      type: 'polyline',
      points: [{ x: 10, y: 20 }, { x: 30, y: 40 }],
    });
  });

  test('hasProgress and cloud docs include a plan-only state', () => {
    const s = savePlanTaskIn(
      defaultState(),
      '2026-12-25',
      { subjectId: 'math', chapters: 2, questions: 20 },
      new Date(2026, 11, 23, 12, 0, 0),
    );
    expect(hasProgress(s)).toBe(true);
    const synced = toSyncedState(s);
    expect(synced.plan).toEqual(s.plan);
    const doc = buildCloudDoc(s, makeMeta({ updatedAt: 123 }));
    expect(doc.state.plan).toEqual(s.plan);
    expect(stateFingerprint(s)).not.toBe(stateFingerprint(defaultState()));
  });

  test('legacy cloud docs without a plan normalize to an empty plan', () => {
    const raw = JSON.parse(JSON.stringify(buildCloudDoc(defaultState(), makeMeta())));
    delete raw.state.plan;
    expect('plan' in raw.state).toBe(false);
    const normalized = normalizeCloudDoc(raw);
    expect(normalized?.state.plan).toEqual({ days: {}, updatedAt: 0 });
    expect(mergeLoadedState(raw.state).plan).toEqual({ days: {}, updatedAt: 0 });
  });

  test('plan merge is last-writer-wins by plan.updatedAt (newer remote)', () => {
    const local = defaultState();
    local.plan = {
      days: { '2026-12-23': [{ subjectId: 'chinese', chapters: 1, questions: 10 }] },
      updatedAt: 100,
    };
    const remote = defaultState();
    remote.plan = {
      days: { '2026-12-25': [{ subjectId: 'math', chapters: 2, questions: 20 }] },
      updatedAt: 200,
    };
    const res = mergeCloudData(
      local,
      makeMeta({ updatedAt: 500 }),
      makeDoc(remote, { updatedAt: 100 }),
    );
    expect(res.state.plan).toEqual(remote.plan);
    expect(res.changedLocal).toBe(true);
    expect(res.shouldPush).toBe(false);
  });

  test('plan merge keeps a newer local plan and pushes it, even if remote doc is newer', () => {
    const local = defaultState();
    local.plan = {
      days: { '2026-12-25': [{ subjectId: 'english', chapters: 1, questions: 15 }] },
      updatedAt: 400,
    };
    const remote = defaultState();
    remote.plan = {
      days: { '2026-12-25': [{ subjectId: 'math', chapters: 2, questions: 20 }] },
      updatedAt: 200,
    };
    const res = mergeCloudData(
      local,
      makeMeta({ updatedAt: 500 }),
      makeDoc(remote, { updatedAt: 100 }),
    );
    expect(res.state.plan).toEqual(local.plan);
    expect(res.changedLocal).toBe(false);
    expect(res.shouldPush).toBe(true);
  });

  test('plan merge handles equal updatedAt ties using the sync tie-breaker', () => {
    const local = defaultState();
    local.plan = {
      days: { '2026-12-24': [{ subjectId: 'chinese', chapters: 1, questions: 0 }] },
      updatedAt: 300,
    };
    const remote = defaultState();
    remote.plan = {
      days: { '2026-12-24': [{ subjectId: 'geography', chapters: 0, questions: 10 }] },
      updatedAt: 300,
    };

    // Remote document updated more recently → remote wins the tie.
    const preferRemote = mergeCloudData(
      local,
      makeMeta({ updatedAt: 100 }),
      makeDoc(remote, { updatedAt: 200 }),
    );
    expect(preferRemote.state.plan).toEqual(remote.plan);
    expect(preferRemote.shouldPush).toBe(false);

    // Local metadata updated more recently → local wins the tie and is pushed.
    const preferLocal = mergeCloudData(
      local,
      makeMeta({ updatedAt: 500 }),
      makeDoc(remote, { updatedAt: 200 }),
    );
    expect(preferLocal.state.plan).toEqual(local.plan);
    expect(preferLocal.shouldPush).toBe(true);
  });

  test('remote reset clears the local plan', () => {
    const local = defaultState();
    local.plan = {
      days: { '2026-12-25': [{ subjectId: 'math', chapters: 2, questions: 20 }] },
      updatedAt: 1000,
    };
    const res = mergeCloudData(
      local,
      makeMeta({ updatedAt: 1000, resetAt: 0 }),
      makeDoc(defaultState(), { updatedAt: 2000, resetAt: 2000 }),
    );
    expect(res.state.plan).toEqual({ days: {}, updatedAt: 0 });
    expect(res.changedLocal).toBe(true);
    expect(res.shouldPush).toBe(false);
  });

  test('custom questions sync: plan/cloud doc includes them and deleted-only state is not progress', () => {
    const input: CustomQuestionInput = {
      id: 'q1',
      subjectId: 'math',
      topic: '代數',
      bank: '數學複習',
      question: '1 + 1 = ?',
      options: ['1', '2', '3', '4'],
      answer: 1,
      explanation: '基本加法',
    };
    const added = saveCustomQuestionIn(defaultState(), input, new Date(1000));
    expect(hasProgress(added)).toBe(true);
    expect(hasProgress(defaultState())).toBe(false);
    const deleted = deleteCustomQuestionIn(added, 'q1', new Date(2000));
    expect(hasProgress(deleted)).toBe(false);
    expect(toSyncedState(deleted).customQuestions).toHaveLength(1);
    expect(toSyncedState(deleted).customQuestions[0].deleted).toBe(true);
    const doc = buildCloudDoc(added, makeMeta({ updatedAt: 10 }));
    expect(doc.state.customQuestions).toEqual(added.customQuestions);
    expect(doc.state.customQuestions[0].bank).toBe('數學複習');
    expect(normalizeCloudDoc(JSON.parse(JSON.stringify(doc)))?.state.customQuestions[0].bank).toBe('數學複習');

    // A legacy progress document with no customQuestions loads as [].
    const raw = JSON.parse(JSON.stringify(doc));
    delete raw.state.customQuestions;
    expect(normalizeCloudDoc(raw)?.state.customQuestions).toEqual([]);
  });

  test('custom questions merge by id with newer updatedAt winning (including soft delete)', () => {
    const input: CustomQuestionInput = {
      id: 'q1',
      subjectId: 'math',
      question: '舊題目',
      options: ['A', 'B', 'C', 'D'],
      answer: 0,
      explanation: '',
    };
    const local = saveCustomQuestionIn(defaultState(), input, new Date(1000));
    const remoteEdit = saveCustomQuestionIn(
      defaultState(),
      { ...input, question: '遠端新題目' },
      new Date(3000),
    );
    const remoteNewer = mergeCloudData(
      local,
      makeMeta({ updatedAt: 1000 }),
      makeDoc(remoteEdit, { updatedAt: 5000 }),
    );
    expect(remoteNewer.state.customQuestions[0].question).toBe('遠端新題目');
    expect(remoteNewer.changedLocal).toBe(true);
    expect(remoteNewer.shouldPush).toBe(false);

    // Newer local soft delete beats an older remote copy and is pushed.
    const localDeleted = deleteCustomQuestionIn(remoteEdit, 'q1', new Date(6000));
    const localWins = mergeCloudData(
      localDeleted,
      makeMeta({ updatedAt: 7000 }),
      makeDoc(local, { updatedAt: 1000 }),
    );
    expect(localWins.state.customQuestions[0].deleted).toBe(true);
    expect(localWins.changedLocal).toBe(false);
    expect(localWins.shouldPush).toBe(true);

    // Both sides keep independent questions; both survive the merge.
    const localExtra = saveCustomQuestionIn(local, { ...input, id: 'q2', question: '本機題目' }, new Date(2000));
    const both = mergeCloudData(
      localExtra,
      makeMeta({ updatedAt: 1000 }),
      makeDoc(remoteEdit, { updatedAt: 5000 }),
    );
    expect(both.state.customQuestions.map((q) => q.id).sort()).toEqual(['q1', 'q2']);
    expect(both.state.customQuestions.find((q) => q.id === 'q1')?.question).toBe('遠端新題目');
    expect(both.state.customQuestions.find((q) => q.id === 'q2')?.question).toBe('本機題目');
    expect(both.shouldPush).toBe(true);
  });

  test('remote reset clears custom questions', () => {
    const local = saveCustomQuestionIn(
      defaultState(),
      { id: 'q1', subjectId: 'chinese', question: '題目', options: ['A', 'B', 'C', 'D'], answer: 0 },
      new Date(1000),
    );
    const res = mergeCloudData(
      local,
      makeMeta({ updatedAt: 1000, resetAt: 0 }),
      makeDoc(defaultState(), { updatedAt: 2000, resetAt: 2000 }),
    );
    expect(res.state.customQuestions).toEqual([]);
    expect(res.changedLocal).toBe(true);
    expect(res.shouldPush).toBe(false);
  });
});
