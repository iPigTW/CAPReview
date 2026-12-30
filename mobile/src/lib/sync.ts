/**
 * Pure cloud-sync data model, tombstones, fingerprinting and merge logic.
 *
 * Kept completely free of React / Firebase / AsyncStorage imports so every rule
 * can be unit-tested with `bun test`.
 */
import {
  defaultState,
  defaultStudyPlan,
  mergeLoadedState,
  normalizeCustomChapters,
  normalizeCustomQuestions,
  normalizeCustomSubjects,
  type AppState,
  type CustomChapter,
  type CustomQuestion,
  type CustomSubject,
  type DayStat,
  type HistoryRecord,
  type QStat,
  type WrongEntry,
} from './core';

export const SYNC_META_KEY = 'capreview.sync.meta.v1';
export const SYNC_SCHEMA_VERSION = 1;
export const SYNC_HISTORY_LIMIT = 60;

/** Fields synced to Cloud Firestore (excludes device-local active quiz `session`). */
export type SyncedState = Omit<AppState, 'session'>;

export type SyncTombstones = {
  bookmarks: Record<string, number>;
  wrong: Record<string, number>;
};

export type SyncMeta = {
  updatedAt: number;
  resetAt: number;
  lastSyncedAt: number | null;
  lastSyncedHash: string | null;
  lastSyncedUid: string | null;
  tombstones: SyncTombstones;
};

export type CloudProgressDoc = {
  v: 1;
  schemaVersion: number;
  updatedAt: number;
  resetAt: number;
  tombstones: SyncTombstones;
  state: SyncedState;
};

export type MergeResult = {
  state: AppState;
  tombstones: SyncTombstones;
  updatedAt: number;
  resetAt: number;
  changedLocal: boolean;
  shouldPush: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function toNumMap(raw: unknown): Record<string, number> {
  if (!isRecord(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = v;
  }
  return out;
}

export function emptyTombstones(): SyncTombstones {
  return { bookmarks: {}, wrong: {} };
}

export function emptySyncMeta(): SyncMeta {
  return {
    updatedAt: 0,
    resetAt: 0,
    lastSyncedAt: null,
    lastSyncedHash: null,
    lastSyncedUid: null,
    tombstones: emptyTombstones(),
  };
}

export function mergeLoadedSyncMeta(raw: unknown): SyncMeta {
  const base = emptySyncMeta();
  if (!isRecord(raw)) return base;
  const tombRaw = isRecord(raw.tombstones) ? raw.tombstones : {};
  return {
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
    resetAt: typeof raw.resetAt === 'number' && Number.isFinite(raw.resetAt) ? raw.resetAt : 0,
    lastSyncedAt:
      typeof raw.lastSyncedAt === 'number' && Number.isFinite(raw.lastSyncedAt) ? raw.lastSyncedAt : null,
    lastSyncedHash: typeof raw.lastSyncedHash === 'string' ? raw.lastSyncedHash : null,
    lastSyncedUid: typeof raw.lastSyncedUid === 'string' ? raw.lastSyncedUid : null,
    tombstones: {
      bookmarks: toNumMap(tombRaw.bookmarks),
      wrong: toNumMap(tombRaw.wrong),
    },
  };
}

/** Extract the synced portion of AppState (everything except device-local `session`). */
export function toSyncedState(state: AppState): SyncedState {
  const { session: _session, ...rest } = state;
  return rest;
}

/** Stable JSON serializer with sorted object keys for deterministic fingerprinting. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** Compute a deterministic fingerprint of synced state (ignores active `session`). */
export function stateFingerprint(state: AppState | SyncedState): string {
  const synced = 'session' in state ? toSyncedState(state) : state;
  return stableStringify(synced);
}

/** True if the state contains any user progress worth keeping over an empty state. */
export function hasProgress(state: AppState | SyncedState): boolean {
  return (
    Object.keys(state.studied).length > 0 ||
    Object.keys(state.qstats).length > 0 ||
    Object.keys(state.wrong).length > 0 ||
    Object.keys(state.bookmarks).length > 0 ||
    state.history.length > 0 ||
    Object.keys(state.days).length > 0 ||
    Object.keys(state.plan?.days ?? {}).length > 0 ||
    (state.customQuestions ?? []).some((q) => !q.deleted) ||
    state.streak.best > 0 ||
    state.streak.current > 0 ||
    state.lastChapter !== null
  );
}

export function normalizeCloudDoc(raw: unknown): CloudProgressDoc | null {
  if (!isRecord(raw) || !isRecord(raw.state)) return null;
  const loaded = mergeLoadedState(raw.state);
  const tombRaw = isRecord(raw.tombstones) ? raw.tombstones : {};
  return {
    v: 1,
    schemaVersion:
      typeof raw.schemaVersion === 'number' && Number.isFinite(raw.schemaVersion)
        ? raw.schemaVersion
        : SYNC_SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
    resetAt: typeof raw.resetAt === 'number' && Number.isFinite(raw.resetAt) ? raw.resetAt : 0,
    tombstones: {
      bookmarks: toNumMap(tombRaw.bookmarks),
      wrong: toNumMap(tombRaw.wrong),
    },
    state: toSyncedState(loaded),
  };
}

export function buildCloudDoc(state: AppState, meta: SyncMeta): CloudProgressDoc {
  return {
    v: 1,
    schemaVersion: SYNC_SCHEMA_VERSION,
    updatedAt: meta.updatedAt,
    resetAt: meta.resetAt,
    tombstones: {
      bookmarks: { ...meta.tombstones.bookmarks },
      wrong: { ...meta.tombstones.wrong },
    },
    state: toSyncedState(state),
  };
}

function mergeMaxNumMap(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (out[k] === undefined || v > out[k]) out[k] = v;
  }
  return out;
}

function mergeTombstones(a: SyncTombstones, b: SyncTombstones): SyncTombstones {
  return {
    bookmarks: mergeMaxNumMap(a.bookmarks, b.bookmarks),
    wrong: mergeMaxNumMap(a.wrong, b.wrong),
  };
}

function mergeStudied(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    // Keep the earliest valid timestamp so original study date is preserved.
    if (out[k] === undefined || (v > 0 && (out[k] <= 0 || v < out[k]))) {
      out[k] = v;
    }
  }
  return out;
}

function mergeBookmarks(
  a: Record<string, number>,
  b: Record<string, number>,
  tombstones: Record<string, number>,
): Record<string, number> {
  const raw = mergeMaxNumMap(a, b);
  const out: Record<string, number> = {};
  for (const [k, ts] of Object.entries(raw)) {
    const del = tombstones[k] ?? 0;
    if (ts > del) out[k] = ts;
  }
  return out;
}

function mergeWrong(
  a: Record<string, WrongEntry>,
  b: Record<string, WrongEntry>,
  tombstones: Record<string, number>,
): Record<string, WrongEntry> {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: Record<string, WrongEntry> = {};
  for (const id of ids) {
    const la = a[id];
    const rb = b[id];
    const chosen: WrongEntry =
      la && rb
        ? {
            wrongCount: Math.max(la.wrongCount || 0, rb.wrongCount || 0),
            lastWrongAt: Math.max(la.lastWrongAt || 0, rb.lastWrongAt || 0),
            chosen: (rb.lastWrongAt || 0) >= (la.lastWrongAt || 0) ? rb.chosen : la.chosen,
          }
        : (la ?? rb)!;
    const del = tombstones[id] ?? 0;
    if ((chosen.lastWrongAt || 0) > del) {
      out[id] = chosen;
    }
  }
  return out;
}

function mergeQStats(
  a: Record<string, QStat>,
  b: Record<string, QStat>,
  preferRemoteOnTie: boolean,
): Record<string, QStat> {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: Record<string, QStat> = {};
  for (const id of ids) {
    const la = a[id];
    const rb = b[id];
    if (!la) {
      out[id] = { ...rb };
      continue;
    }
    if (!rb) {
      out[id] = { ...la };
      continue;
    }
    const lTotal = (la.right || 0) + (la.wrong || 0);
    const rTotal = (rb.right || 0) + (rb.wrong || 0);
    const ok =
      rTotal > lTotal ? rb.ok : lTotal > rTotal ? la.ok : preferRemoteOnTie ? rb.ok : la.ok;
    out[id] = {
      ok: !!ok,
      right: Math.max(la.right || 0, rb.right || 0),
      wrong: Math.max(la.wrong || 0, rb.wrong || 0),
    };
  }
  return out;
}

function mergeHistory(a: HistoryRecord[], b: HistoryRecord[]): HistoryRecord[] {
  const map = new Map<string, HistoryRecord>();
  for (const r of a) {
    if (r && typeof r.id === 'string') map.set(r.id, r);
  }
  for (const r of b) {
    if (r && typeof r.id === 'string') {
      const existing = map.get(r.id);
      if (!existing || (r.ts || 0) >= (existing.ts || 0)) map.set(r.id, r);
    }
  }
  return Array.from(map.values())
    .sort((x, y) => (y.ts || 0) - (x.ts || 0))
    .slice(0, SYNC_HISTORY_LIMIT);
}

function mergeDays(a: Record<string, DayStat>, b: Record<string, DayStat>): Record<string, DayStat> {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: Record<string, DayStat> = {};
  for (const day of ids) {
    const la = a[day];
    const rb = b[day];
    out[day] = {
      read: Math.max(la?.read || 0, rb?.read || 0),
      answered: Math.max(la?.answered || 0, rb?.answered || 0),
    };
  }
  return out;
}

function mergeStreak(a: AppState['streak'], b: AppState['streak']): AppState['streak'] {
  const best = Math.max(a.best || 0, b.best || 0);
  const aDay = a.lastDay || '';
  const bDay = b.lastDay || '';
  if (aDay === bDay) {
    return {
      current: Math.max(a.current || 0, b.current || 0),
      best,
      lastDay: a.lastDay ?? b.lastDay ?? null,
    };
  }
  if (bDay > aDay) {
    return { current: b.current || 0, best, lastDay: b.lastDay };
  }
  return { current: a.current || 0, best, lastDay: a.lastDay };
}

function mergeCustomQuestions(
  a: CustomQuestion[],
  b: CustomQuestion[],
  preferRemoteOnTie: boolean,
): CustomQuestion[] {
  const map = new Map<string, CustomQuestion>();
  for (const q of a ?? []) map.set(q.id, q);
  for (const q of b ?? []) {
    const prev = map.get(q.id);
    if (!prev || q.updatedAt > prev.updatedAt || (q.updatedAt === prev.updatedAt && preferRemoteOnTie)) {
      map.set(q.id, q);
    }
  }
  return normalizeCustomQuestions(Array.from(map.values()));
}

function mergeCustomSubjects(
  a: CustomSubject[],
  b: CustomSubject[],
  preferRemoteOnTie: boolean,
): CustomSubject[] {
  const map = new Map<string, CustomSubject>();
  for (const s of a ?? []) map.set(s.id, s);
  for (const s of b ?? []) {
    const prev = map.get(s.id);
    if (!prev || s.updatedAt > prev.updatedAt || (s.updatedAt === prev.updatedAt && preferRemoteOnTie)) {
      map.set(s.id, s);
    }
  }
  return normalizeCustomSubjects(Array.from(map.values()));
}

function mergeCustomChapters(
  a: CustomChapter[],
  b: CustomChapter[],
  preferRemoteOnTie: boolean,
): CustomChapter[] {
  const map = new Map<string, CustomChapter>();
  for (const c of a ?? []) map.set(c.id, c);
  for (const c of b ?? []) {
    const prev = map.get(c.id);
    if (!prev || c.updatedAt > prev.updatedAt || (c.updatedAt === prev.updatedAt && preferRemoteOnTie)) {
      map.set(c.id, c);
    }
  }
  return normalizeCustomChapters(Array.from(map.values()));
}

function mergeDaily(a: AppState['daily'], b: AppState['daily']): AppState['daily'] {
  const aDate = a.date || '';
  const bDate = b.date || '';
  if (aDate === bDate) {
    return {
      date: a.date ?? b.date ?? null,
      read: Math.max(a.read || 0, b.read || 0),
      answered: Math.max(a.answered || 0, b.answered || 0),
      quizzes: Math.max(a.quizzes || 0, b.quizzes || 0),
      fixed: Math.max(a.fixed || 0, b.fixed || 0),
      chapters: mergeMaxNumMap(a.chapters || {}, b.chapters || {}),
    };
  }
  return bDate > aDate ? { ...b, chapters: { ...b.chapters } } : { ...a, chapters: { ...a.chapters } };
}

function sameNumberMap(a: Record<string, number>, b: Record<string, number>): boolean {
  return stableStringify(a) === stableStringify(b);
}

/**
 * Reconcile local state & sync metadata with the remote Firestore document.
 * Always preserves the device-local active quiz `session`.
 */
export function mergeCloudData(
  localState: AppState,
  localMeta: SyncMeta,
  remote: CloudProgressDoc | null,
): MergeResult {
  const localHash = stateFingerprint(localState);

  if (!remote) {
    return {
      state: localState,
      tombstones: localMeta.tombstones,
      updatedAt: localMeta.updatedAt,
      resetAt: localMeta.resetAt,
      changedLocal: false,
      shouldPush: hasProgress(localState) || localMeta.resetAt > 0,
    };
  }

  const remoteHash = stateFingerprint(remote.state);

  // Remote reset supersedes older local progress.
  if (remote.resetAt > localMeta.resetAt && remote.resetAt >= localMeta.updatedAt) {
    const nextState: AppState = {
      ...defaultState(),
      ...remote.state,
      session: localState.session,
    };
    const nextHash = stateFingerprint(nextState);
    return {
      state: nextState,
      tombstones: remote.tombstones,
      updatedAt: Math.max(remote.updatedAt, remote.resetAt),
      resetAt: remote.resetAt,
      changedLocal: nextHash !== localHash,
      shouldPush: false,
    };
  }

  // Local reset supersedes older remote progress.
  if (localMeta.resetAt > remote.resetAt && localMeta.resetAt >= remote.updatedAt) {
    return {
      state: localState,
      tombstones: localMeta.tombstones,
      updatedAt: Math.max(localMeta.updatedAt, localMeta.resetAt),
      resetAt: localMeta.resetAt,
      changedLocal: false,
      shouldPush:
        localHash !== remoteHash ||
        localMeta.resetAt !== remote.resetAt ||
        !sameNumberMap(localMeta.tombstones.bookmarks, remote.tombstones.bookmarks) ||
        !sameNumberMap(localMeta.tombstones.wrong, remote.tombstones.wrong),
    };
  }

  const tombstones = mergeTombstones(localMeta.tombstones, remote.tombstones);
  const preferRemoteOnTie = remote.updatedAt >= localMeta.updatedAt;
  const localPlan = localState.plan ?? defaultStudyPlan();
  const remotePlan = remote.state.plan ?? defaultStudyPlan();
  // The plan is a single user-authored document, so last-writer-wins on `updatedAt`.
  const mergedPlan =
    remotePlan.updatedAt > localPlan.updatedAt
      ? remotePlan
      : localPlan.updatedAt > remotePlan.updatedAt
        ? localPlan
        : preferRemoteOnTie
          ? remotePlan
          : localPlan;
  const mergedSynced: SyncedState = {
    v: 1,
    studied: mergeStudied(localState.studied, remote.state.studied),
    qstats: mergeQStats(localState.qstats, remote.state.qstats, preferRemoteOnTie),
    wrong: mergeWrong(localState.wrong, remote.state.wrong, tombstones.wrong),
    bookmarks: mergeBookmarks(localState.bookmarks, remote.state.bookmarks, tombstones.bookmarks),
    history: mergeHistory(localState.history, remote.state.history),
    days: mergeDays(localState.days, remote.state.days),
    streak: mergeStreak(localState.streak, remote.state.streak),
    daily: mergeDaily(localState.daily, remote.state.daily),
    plan: mergedPlan,
    customQuestions: mergeCustomQuestions(
      localState.customQuestions ?? [],
      remote.state.customQuestions ?? [],
      preferRemoteOnTie,
    ),
    customSubjects: mergeCustomSubjects(
      localState.customSubjects ?? [],
      remote.state.customSubjects ?? [],
      preferRemoteOnTie,
    ),
    customChapters: mergeCustomChapters(
      localState.customChapters ?? [],
      remote.state.customChapters ?? [],
      preferRemoteOnTie,
    ),
    lastChapter: preferRemoteOnTie
      ? (remote.state.lastChapter ?? localState.lastChapter)
      : (localState.lastChapter ?? remote.state.lastChapter),
    settings: preferRemoteOnTie
      ? { ...localState.settings, ...remote.state.settings }
      : { ...remote.state.settings, ...localState.settings },
  };

  const mergedState: AppState = {
    ...mergedSynced,
    session: localState.session,
  };
  const mergedHash = stateFingerprint(mergedSynced);
  const changedLocal = mergedHash !== localHash;
  const tombChangedRemote =
    !sameNumberMap(tombstones.bookmarks, remote.tombstones.bookmarks) ||
    !sameNumberMap(tombstones.wrong, remote.tombstones.wrong);
  const shouldPush = mergedHash !== remoteHash || tombChangedRemote;

  return {
    state: mergedState,
    tombstones,
    updatedAt: Math.max(localMeta.updatedAt, remote.updatedAt),
    resetAt: Math.max(localMeta.resetAt, remote.resetAt),
    changedLocal,
    shouldPush,
  };
}

/** Update local tombstones when a bookmark is added or removed. */
export function recordBookmarkTombstone(
  tombstones: SyncTombstones,
  chapterId: string,
  removed: boolean,
  now: number,
): SyncTombstones {
  const bookmarks = { ...tombstones.bookmarks };
  if (removed) {
    bookmarks[chapterId] = now;
  } else {
    delete bookmarks[chapterId];
  }
  return { ...tombstones, bookmarks };
}

/** Update local tombstones when a wrongbook item is cleared/removed or re-added. */
export function recordWrongTombstones(
  tombstones: SyncTombstones,
  prevWrong: Record<string, WrongEntry>,
  nextWrong: Record<string, WrongEntry>,
  now: number,
): SyncTombstones {
  let changed = false;
  const wrong = { ...tombstones.wrong };
  for (const id of Object.keys(prevWrong)) {
    if (!nextWrong[id]) {
      wrong[id] = now;
      changed = true;
    }
  }
  for (const id of Object.keys(nextWrong)) {
    if (!prevWrong[id] && wrong[id] !== undefined) {
      delete wrong[id];
      changed = true;
    }
  }
  return changed ? { ...tombstones, wrong } : tombstones;
}
