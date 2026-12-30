/**
 * Reactive store for the CAPReview Expo app.
 *
 * State is kept in a ref (so a sequence of actions in the same tick always sees
 * the latest value) and mirrored into React state for rendering. Every commit
 * is written to AsyncStorage under the same key the web app used.
 *
 * Optional Google account sync persists metadata under `capreview.sync.meta.v1`
 * (keeping `capreview.state.v1` schema-compatible with the WebView app) and
 * syncs progress to Firebase Cloud Firestore when configured and signed in.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState as RNAppState } from 'react-native';

import { getMissingFirebaseKeys, isFirebaseConfigured } from '@/config/firebase';
import {
  STORAGE_KEY,
  VOL_KEYS,
  advanceSession,
  applyCustomCurriculum,
  addCustomQuestionsIn,
  deleteCustomBankIn,
  moveCustomQuestionsToBankIn,
  renameCustomBankIn,
  applyPick,
  chapterMap,
  clearStudyPlanIn,
  createSession,
  defaultState,
  deleteCustomQuestionIn,
  mergeLoadedState,
  removePlanTaskIn,
  deleteCustomChapterIn,
  deleteCustomSubjectIn,
  saveCustomChapterIn,
  saveCustomQuestionIn,
  saveCustomSubjectIn,
  savePlanTaskIn,
  setCustomQuestionRuntime,
  subjects,
  toggleSubject,
  toggleVolume,
  visitChapterIn,
  withDaily,
  type AppState,
  type CustomChapterInput,
  type CustomQuestionInput,
  type CustomSubjectInput,
  type LaunchParams,
  type Mode,
  type PlanTaskInput,
  type QuizSelection,
  type VolKey,
} from '@/lib/core';
import {
  SYNC_META_KEY,
  buildCloudDoc,
  emptySyncMeta,
  emptyTombstones,
  mergeCloudData,
  mergeLoadedSyncMeta,
  recordBookmarkTombstone,
  recordWrongTombstones,
  stateFingerprint,
  type SyncMeta,
} from '@/lib/sync';
import { friendlySyncError, isOfflineError, syncWithCloud } from '@/services/cloudSync';
import {
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  type AuthUser,
} from '@/services/googleAuth';

export type ToastState = { id: number; msg: string } | null;

export type SyncStatus =
  | 'unconfigured'
  | 'idle'
  | 'signing-in'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export type SyncContextValue = {
  configured: boolean;
  missingKeys: string[];
  user: AuthUser | null;
  authReady: boolean;
  status: SyncStatus;
  lastSyncedAt: number | null;
  pendingChanges: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: (opts?: { silent?: boolean }) => Promise<void>;
};

type StoreValue = {
  state: AppState;
  ready: boolean;
  toast: ToastState;
  showToast: (msg: string) => void;
  overlay: boolean;
  openReset: () => void;
  closeOverlay: () => void;
  confirmReset: () => void;
  sel: QuizSelection;
  setMode: (mode: Mode) => void;
  toggleVol: (vol: VolKey) => void;
  allVols: () => void;
  toggleSubj: (id: string) => void;
  allSubjs: () => void;
  setCount: (n: number) => void;
  visitChapter: (id: string) => void;
  toggleBookmark: (id: string) => void;
  removeWrong: (id: string) => void;
  launchQuiz: (params: LaunchParams) => boolean;
  pickOption: (displayIndex: number) => void;
  nextQuestion: () => { progressed: boolean; recordId: string | null };
  savePlanTask: (dateKey: string, input: PlanTaskInput) => void;
  removePlanTask: (dateKey: string, subjectId: string) => void;
  clearStudyPlan: () => void;
  saveCustomQuestion: (input: CustomQuestionInput) => void;
  addCustomQuestions: (inputs: CustomQuestionInput[]) => void;
  moveCustomQuestionsToBank: (ids: string[], bank: string) => void;
  renameCustomBank: (from: string, to: string) => void;
  deleteCustomBank: (name: string) => void;
  deleteCustomQuestion: (id: string) => void;
  saveCustomSubject: (input: CustomSubjectInput) => void;
  deleteCustomSubject: (id: string) => void;
  saveCustomChapter: (input: CustomChapterInput) => void;
  deleteCustomChapter: (id: string) => void;
  sync: SyncContextValue;
};

const SYNC_DEBOUNCE_MS = 3000;
const StoreContext = createContext<StoreValue | null>(null);

const freshSel = (): QuizSelection => ({
  mode: 'practice',
  vols: VOL_KEYS.slice(),
  subjects: subjects.map((s) => s.id),
  count: 10,
});

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const configured = useMemo(() => isFirebaseConfigured(), []);
  const missingKeys = useMemo(() => getMissingFirebaseKeys(), []);

  const [state, setState] = useState<AppState>(() => defaultState());
  const [ready, setReady] = useState(false);
  const [sel, setSel] = useState<QuizSelection>(freshSel);
  const [toast, setToast] = useState<ToastState>(null);
  const [overlay, setOverlay] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(!configured);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(configured ? 'idle' : 'unconfigured');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [pendingChanges, setPendingChanges] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const stateRef = useRef<AppState>(state);
  const readyRef = useRef(false);
  const saveFailedRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastIdRef = useRef(0);

  const syncMetaRef = useRef<SyncMeta>(emptySyncMeta());
  const userRef = useRef<AuthUser | null>(null);
  const syncingRef = useRef(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runSyncRef = useRef<(opts?: { silent?: boolean }) => Promise<void>>(async () => {});

  const showToast = useCallback((msg: string) => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, msg });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 1900);
  }, []);

  const persistSyncMeta = useCallback((meta: SyncMeta) => {
    syncMetaRef.current = meta;
    setLastSyncedAt(meta.lastSyncedAt);
    if (!readyRef.current) return;
    AsyncStorage.setItem(SYNC_META_KEY, JSON.stringify(meta)).catch(() => {});
  }, []);

  const scheduleAutoSync = useCallback(
    (delayMs = SYNC_DEBOUNCE_MS) => {
      if (!configured || !userRef.current) return;
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        syncTimerRef.current = null;
        void runSyncRef.current({ silent: true });
      }, delayMs);
    },
    [configured],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

  const commit = useCallback(
    (
      next: AppState,
      opts?: {
        tombstones?: SyncMeta['tombstones'];
        isReset?: boolean;
        fromSync?: boolean;
      },
    ) => {
      const prev = stateRef.current;
      const prevHash = stateFingerprint(prev);
      const nextHash = stateFingerprint(next);
      const now = Date.now();

      stateRef.current = next;
      applyCustomCurriculum(next.customSubjects, next.customChapters);
      setCustomQuestionRuntime(next.customQuestions);
      setState(next);
      if (!readyRef.current) return;

      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {
        if (!saveFailedRef.current) {
          saveFailedRef.current = true;
          showToast('無法儲存進度，請檢查儲存空間');
        }
      });

      if (opts?.fromSync) return;

      const meta = syncMetaRef.current;
      let nextTombstones = opts?.tombstones ?? meta.tombstones;
      if (!opts?.isReset && !opts?.tombstones && prev.wrong !== next.wrong) {
        nextTombstones = recordWrongTombstones(nextTombstones, prev.wrong, next.wrong, now);
      }

      const contentChanged = nextHash !== prevHash;
      const tombChanged = nextTombstones !== meta.tombstones;
      if (opts?.isReset || contentChanged || tombChanged) {
        const nextMeta: SyncMeta = {
          ...meta,
          updatedAt: now,
          resetAt: opts?.isReset ? now : meta.resetAt,
          tombstones: nextTombstones,
        };
        persistSyncMeta(nextMeta);
        if (configured && userRef.current) {
          setPendingChanges(true);
          scheduleAutoSync(opts?.isReset ? 300 : SYNC_DEBOUNCE_MS);
        }
      }
    },
    [configured, persistSyncMeta, scheduleAutoSync, showToast],
  );

  const runSync = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!configured) return;
      const activeUser = userRef.current;
      if (!activeUser || !readyRef.current) return;
      if (syncingRef.current) return;

      if (syncTimerRef.current) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }

      syncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      const snapshotState = stateRef.current;
      const snapshotMeta = syncMetaRef.current;
      const snapshotHash = stateFingerprint(snapshotState);

      try {
        const outcome = await syncWithCloud(activeUser.uid, snapshotState, snapshotMeta);
        // Ignore result if the user signed out or switched accounts mid-sync.
        if (userRef.current?.uid !== activeUser.uid) {
          syncingRef.current = false;
          return;
        }

        const currentHash = stateFingerprint(stateRef.current);
        if (currentHash !== snapshotHash) {
          // Local edits occurred while syncing; re-merge without losing them and push again.
          const remoteDoc = buildCloudDoc(outcome.state, outcome.meta);
          const reconciled = mergeCloudData(stateRef.current, syncMetaRef.current, remoteDoc);
          if (reconciled.changedLocal) {
            commit(reconciled.state, { fromSync: true });
          }
          persistSyncMeta({
            ...syncMetaRef.current,
            tombstones: reconciled.tombstones,
            updatedAt: Math.max(syncMetaRef.current.updatedAt, reconciled.updatedAt),
            resetAt: Math.max(syncMetaRef.current.resetAt, reconciled.resetAt),
            lastSyncedAt: outcome.meta.lastSyncedAt,
            lastSyncedHash: outcome.meta.lastSyncedHash,
            lastSyncedUid: activeUser.uid,
          });
          setPendingChanges(true);
          setSyncStatus('idle');
          scheduleAutoSync(1200);
        } else {
          if (outcome.changedLocal) {
            commit(withDaily(outcome.state), { fromSync: true });
          }
          persistSyncMeta(outcome.meta);
          setPendingChanges(false);
          setSyncStatus('synced');
          if (!opts?.silent) {
            showToast(outcome.changedLocal ? '同步完成，已更新學習進度' : '已與雲端保持同步');
          }
        }
      } catch (err) {
        const offline = isOfflineError(err);
        const msg = friendlySyncError(err);
        setSyncStatus(offline ? 'offline' : 'error');
        setSyncError(msg);
        if (!opts?.silent) {
          showToast(offline ? '目前離線，稍後自動同步' : '同步失敗，請稍後再試');
        }
      } finally {
        syncingRef.current = false;
      }
    },
    [commit, configured, persistSyncMeta, scheduleAutoSync, showToast],
  );

  useEffect(() => {
    runSyncRef.current = runSync;
  }, [runSync]);

  // Load persisted progress and sync metadata once on startup.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let loaded = defaultState();
      let loadedMeta = emptySyncMeta();
      try {
        const [raw, rawMeta] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(SYNC_META_KEY),
        ]);
        if (raw) loaded = mergeLoadedState(JSON.parse(raw));
        if (rawMeta) loadedMeta = mergeLoadedSyncMeta(JSON.parse(rawMeta));
      } catch {
        loaded = defaultState();
        loadedMeta = emptySyncMeta();
      }
      loaded = withDaily(loaded);
      if (cancelled) return;
      stateRef.current = loaded;
      applyCustomCurriculum(loaded.customSubjects, loaded.customChapters);
      setCustomQuestionRuntime(loaded.customQuestions);
      syncMetaRef.current = loadedMeta;
      setState(loaded);
      setLastSyncedAt(loadedMeta.lastSyncedAt);
      setPendingChanges(
        loadedMeta.lastSyncedHash !== null && stateFingerprint(loaded) !== loadedMeta.lastSyncedHash,
      );
      readyRef.current = true;
      // Normalise what is on disk (e.g. fill in a fresh daily record).
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(loaded)).catch(() => {});
      setReady(true);

      if (configured && userRef.current) {
        void runSyncRef.current({ silent: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [configured]);

  // Subscribe to Firebase auth changes (no-op when unconfigured).
  useEffect(() => {
    if (!configured) return;
    const unsubscribe = subscribeAuthState((nextUser) => {
      const prevUid = userRef.current?.uid ?? null;
      userRef.current = nextUser;
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        if (syncTimerRef.current) {
          clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        setSyncStatus('idle');
        setSyncError(null);
        setPendingChanges(false);
        return;
      }
      const sameUser =
        syncMetaRef.current.lastSyncedUid === nextUser.uid &&
        syncMetaRef.current.lastSyncedHash === stateFingerprint(stateRef.current);
      setPendingChanges(!sameUser);
      if (readyRef.current && nextUser.uid !== prevUid) {
        void runSyncRef.current({ silent: true });
      }
    });
    return unsubscribe;
  }, [configured]);

  // Auto-sync when app returns to the foreground.
  useEffect(() => {
    if (!configured) return;
    const sub = RNAppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && readyRef.current && userRef.current) {
        void runSyncRef.current({ silent: true });
      }
    });
    return () => sub.remove();
  }, [configured]);

  const signIn = useCallback(async () => {
    if (!configured) {
      showToast('請先完成 Firebase 設定');
      return;
    }
    setSyncStatus('signing-in');
    setSyncError(null);
    const result = await signInWithGoogle();
    if (!result.ok) {
      setSyncStatus(result.cancelled ? 'idle' : 'error');
      if (!result.cancelled) {
        setSyncError(result.message);
        showToast(result.message);
      }
      return;
    }
    userRef.current = result.user;
    setUser(result.user);
    setAuthReady(true);
    showToast('已登入 Google 帳號');
    await runSyncRef.current({ silent: false });
  }, [configured, showToast]);

  const signOut = useCallback(async () => {
    if (!configured) return;
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    await signOutGoogle();
    userRef.current = null;
    setUser(null);
    setSyncStatus('idle');
    setSyncError(null);
    setPendingChanges(false);
    showToast('已登出，本機學習資料已保留');
  }, [configured, showToast]);

  /* ---------------- progress actions ---------------- */

  const visitChapter = useCallback(
    (id: string) => {
      commit(visitChapterIn(stateRef.current, id));
    },
    [commit],
  );

  const toggleBookmark = useCallback(
    (id: string) => {
      if (!chapterMap[id]) return;
      const s = stateRef.current;
      const now = Date.now();
      const bookmarks = { ...s.bookmarks };
      let removed = false;
      if (bookmarks[id]) {
        delete bookmarks[id];
        removed = true;
        showToast('已移除收藏');
      } else {
        bookmarks[id] = now;
        showToast('已加入收藏');
      }
      const tombstones = recordBookmarkTombstone(syncMetaRef.current.tombstones, id, removed, now);
      commit({ ...s, bookmarks }, { tombstones });
    },
    [commit, showToast],
  );

  const removeWrong = useCallback(
    (id: string) => {
      const s = stateRef.current;
      if (!s.wrong[id]) return;
      const wrong = { ...s.wrong };
      delete wrong[id];
      commit({ ...s, wrong });
      showToast('已從錯題本移除');
    },
    [commit, showToast],
  );

  const launchQuiz = useCallback(
    (params: LaunchParams) => {
      const session = createSession(stateRef.current, params);
      if (!session) {
        showToast('這個範圍目前沒有題目');
        return false;
      }
      commit({ ...stateRef.current, session });
      return true;
    },
    [commit, showToast],
  );

  const pickOption = useCallback(
    (displayIndex: number) => {
      commit(applyPick(stateRef.current, displayIndex));
    },
    [commit],
  );

  const nextQuestion = useCallback(() => {
    const before = stateRef.current;
    const { state: next, recordId } = advanceSession(before);
    if (next !== before) commit(next);
    return { progressed: next !== before, recordId };
  }, [commit]);

  const savePlanTask = useCallback(
    (dateKey: string, input: PlanTaskInput) => {
      const next = savePlanTaskIn(stateRef.current, dateKey, input);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const removePlanTask = useCallback(
    (dateKey: string, subjectId: string) => {
      const next = removePlanTaskIn(stateRef.current, dateKey, subjectId);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const clearStudyPlan = useCallback(() => {
    const next = clearStudyPlanIn(stateRef.current);
    if (next !== stateRef.current) commit(next);
  }, [commit]);

  const saveCustomQuestion = useCallback(
    (input: CustomQuestionInput) => {
      const next = saveCustomQuestionIn(stateRef.current, input);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const addCustomQuestions = useCallback(
    (inputs: CustomQuestionInput[]) => {
      if (!inputs.length) return;
      const next = addCustomQuestionsIn(stateRef.current, inputs);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const moveCustomQuestionsToBank = useCallback(
    (ids: string[], bank: string) => {
      const next = moveCustomQuestionsToBankIn(stateRef.current, ids, bank);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const renameCustomBank = useCallback(
    (from: string, to: string) => {
      const next = renameCustomBankIn(stateRef.current, from, to);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const deleteCustomBank = useCallback(
    (name: string) => {
      const next = deleteCustomBankIn(stateRef.current, name);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const deleteCustomQuestion = useCallback(
    (id: string) => {
      const next = deleteCustomQuestionIn(stateRef.current, id);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const saveCustomSubject = useCallback(
    (input: CustomSubjectInput) => {
      const next = saveCustomSubjectIn(stateRef.current, input);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const deleteCustomSubject = useCallback(
    (id: string) => {
      const next = deleteCustomSubjectIn(stateRef.current, id);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const saveCustomChapter = useCallback(
    (input: CustomChapterInput) => {
      const next = saveCustomChapterIn(stateRef.current, input);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const deleteCustomChapter = useCallback(
    (id: string) => {
      const next = deleteCustomChapterIn(stateRef.current, id);
      if (next !== stateRef.current) commit(next);
    },
    [commit],
  );

  const confirmReset = useCallback(() => {
    commit(withDaily(defaultState()), { isReset: true, tombstones: emptyTombstones() });
    setSel(freshSel());
    setOverlay(false);
    showToast('已重設學習資料');
  }, [commit, showToast]);

  const openReset = useCallback(() => setOverlay(true), []);
  const closeOverlay = useCallback(() => setOverlay(false), []);

  /* ---------------- quiz setup selection (not persisted) ---------------- */

  const setMode = useCallback((mode: Mode) => setSel((prev) => ({ ...prev, mode })), []);
  const toggleVol = useCallback((vol: VolKey) => setSel((prev) => toggleVolume(prev, vol)), []);
  const allVols = useCallback(() => setSel((prev) => ({ ...prev, vols: VOL_KEYS.slice() })), []);
  const toggleSubj = useCallback((id: string) => setSel((prev) => toggleSubject(prev, id)), []);
  const allSubjs = useCallback(
    () => setSel((prev) => ({ ...prev, subjects: subjects.map((s) => s.id) })),
    [],
  );
  const setCount = useCallback((n: number) => {
    if (n > 0) setSel((prev) => ({ ...prev, count: n }));
  }, []);

  const sync = useMemo<SyncContextValue>(
    () => ({
      configured,
      missingKeys,
      user,
      authReady,
      status: syncStatus,
      lastSyncedAt,
      pendingChanges,
      error: syncError,
      signIn,
      signOut,
      syncNow: runSync,
    }),
    [
      configured,
      missingKeys,
      user,
      authReady,
      syncStatus,
      lastSyncedAt,
      pendingChanges,
      syncError,
      signIn,
      signOut,
      runSync,
    ],
  );

  const value = useMemo<StoreValue>(
    () => ({
      state,
      ready,
      toast,
      showToast,
      overlay,
      openReset,
      closeOverlay,
      confirmReset,
      sel,
      setMode,
      toggleVol,
      allVols,
      toggleSubj,
      allSubjs,
      setCount,
      visitChapter,
      toggleBookmark,
      removeWrong,
      launchQuiz,
      pickOption,
      nextQuestion,
      savePlanTask,
      removePlanTask,
      clearStudyPlan,
      saveCustomQuestion,
      addCustomQuestions,
      moveCustomQuestionsToBank,
      renameCustomBank,
      deleteCustomBank,
      deleteCustomQuestion,
      saveCustomSubject,
      deleteCustomSubject,
      saveCustomChapter,
      deleteCustomChapter,
      sync,
    }),
    [
      state,
      ready,
      toast,
      showToast,
      overlay,
      openReset,
      closeOverlay,
      confirmReset,
      sel,
      setMode,
      toggleVol,
      allVols,
      toggleSubj,
      allSubjs,
      setCount,
      visitChapter,
      toggleBookmark,
      removeWrong,
      launchQuiz,
      pickOption,
      nextQuestion,
      savePlanTask,
      removePlanTask,
      clearStudyPlan,
      saveCustomQuestion,
      addCustomQuestions,
      moveCustomQuestionsToBank,
      renameCustomBank,
      deleteCustomBank,
      deleteCustomQuestion,
      saveCustomSubject,
      deleteCustomSubject,
      saveCustomChapter,
      deleteCustomChapter,
      sync,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
