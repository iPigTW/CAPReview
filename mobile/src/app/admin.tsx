/**
 * 共享題庫管理後台（/admin）：
 * - 原生 App 與網頁版皆可透過授權的管理員 Google 帳號（Firebase ID Token）直接進入。
 * - 網頁版另保留管理員金鑰（X-Admin-Key）作為備援登入方式（僅存於目前分頁 sessionStorage）。
 */
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/Screen';
import {
  AppButton,
  Card,
  Chip,
  Icon,
  IconButton,
  Tag,
} from '@/components/ui';
import {
  QUIZ_KEYS,
  SHORT_NAME,
  fmtDateTime,
  subjectMap,
} from '@/lib/core';
import { fonts, type ThemeColors } from '@/lib/theme';
import { getIdToken } from '@/services/googleAuth';
import {
  adminDeleteSharedBank,
  adminGetSharedBank,
  adminListSharedBanks,
  adminSetSharedBankStatus,
  type AdminAuth,
  type AdminBankPack,
  type AdminBankStatus,
  type AdminBankSummary,
  type AdminStats,
} from '@/services/sharedBanks';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

const SESSION_KEY = 'capreview.admin.key';

function shortSubject(id: string): string {
  return SHORT_NAME[id] || subjectMap[id]?.name || id;
}

function rememberKey(key: string | null) {
  if (Platform.OS !== 'web') return;
  try {
    if (key) sessionStorage.setItem(SESSION_KEY, key);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // sessionStorage may be unavailable in some privacy modes.
  }
}

function readRememberedKey(): string {
  if (Platform.OS !== 'web') return '';
  try {
    return sessionStorage.getItem(SESSION_KEY) || '';
  } catch {
    return '';
  }
}

function errText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function StatBox({ label, value, tone }: { label: string; value: number; tone: 'brand' | 'ok' | 'bad' | 'gold' | 'accent' }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const color =
    tone === 'ok'
      ? colors.ok
      : tone === 'bad'
        ? colors.bad
        : tone === 'gold'
          ? colors.goldInk
          : tone === 'accent'
            ? colors.accentDeep
            : colors.brand;
  return (
    <View style={styles.stat} testID={`admin-stat-${label}`}>
      <Text style={[styles.statNum, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function AdminScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { showToast, sync } = useStore();
  const isWeb = Platform.OS === 'web';

  const [keyInput, setKeyInput] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [authMode, setAuthMode] = useState<'account' | 'key' | null>(null);
  const [authed, setAuthed] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [accountDenied, setAccountDenied] = useState(false);

  const [banks, setBanks] = useState<AdminBankSummary[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'hidden'>('all');

  const [detail, setDetail] = useState<AdminBankPack | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminBankSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const applyList = (res: { banks: AdminBankSummary[]; stats: AdminStats }) => {
    setBanks(res.banks);
    setStats(res.stats);
  };

  const forceLogout = useCallback((message: string) => {
    setAuthed(false);
    setAuthMode(null);
    setAdminKey('');
    setBanks([]);
    setStats(null);
    setDetail(null);
    setDeleteTarget(null);
    setLoginError(message);
    setAccountDenied(false);
    rememberKey(null);
  }, []);

  const isAuthFailure = (msg: string) =>
    msg.includes('管理員金鑰') || msg.includes('管理員權限') || msg.includes('登入狀態已失效');

  const resolveAuth = async (): Promise<AdminAuth | null> => {
    if (authMode === 'account') {
      const idToken = await getIdToken();
      if (idToken) return { idToken };
    }
    if (isWeb && adminKey) return { adminKey };
    return null;
  };

  const loadWithAccount = useCallback(async () => {
    if (!sync.user) return;
    setLoginLoading(true);
    setLoginError('');
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('無法取得 Google 登入憑證，請重新登入');
      const res = await adminListSharedBanks({ idToken });
      applyList(res);
      setAuthMode('account');
      setAuthed(true);
      setActionError('');
      setAccountDenied(false);
    } catch (err) {
      setAuthed(false);
      setAuthMode(null);
      const msg = errText(err, '管理員帳號驗證失敗，請稍後再試');
      setAccountDenied(msg.includes('管理員權限'));
      setLoginError(msg);
    } finally {
      setLoginLoading(false);
    }
  }, [sync.user]);

  // Automatically try to authenticate whenever a Google account signs in.
  // The server checks admin emails/UIDs stored in Cloudflare KV; the client
  // never decides admin status from a bundled or hardcoded email.
  useEffect(() => {
    if (!sync.user || authed) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled) void loadWithAccount();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sync.user, authed, loadWithAccount]);

  // Restore an existing admin-key session for this browser tab (Web fallback).
  // Skip while signed in with a Google account unless it was denied admin
  // access (then the web key remains usable as a fallback).
  useEffect(() => {
    if (!isWeb || authed || (sync.user && !accountDenied)) return;
    let cancelled = false;
    const saved = readRememberedKey();
    if (!saved) return;
    adminListSharedBanks({ adminKey: saved })
      .then((res) => {
        if (cancelled) return;
        setAdminKey(saved);
        setAuthMode('key');
        applyList(res);
        setAuthed(true);
        setLoginError('');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        rememberKey(null);
        setLoginError(errText(err, '管理員金鑰已失效，請重新登入'));
      });
    return () => {
      cancelled = true;
    };
  }, [isWeb, authed, sync.user, accountDenied]);

  const login = async () => {
    if (!isWeb) return;
    const key = keyInput.trim();
    if (!key) {
      setLoginError('請輸入管理員金鑰');
      return;
    }
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await adminListSharedBanks({ adminKey: key });
      setAdminKey(key);
      setAuthMode('key');
      applyList(res);
      setAuthed(true);
      setActionError('');
      setQuery('');
      setStatusFilter('all');
      rememberKey(key);
    } catch (err) {
      setLoginError(errText(err, '登入失敗，請確認管理員金鑰'));
    } finally {
      setLoginLoading(false);
    }
  };

  const logout = () => {
    forceLogout('');
    setKeyInput('');
    setActionError('');
  };

  const refresh = async (silent = false) => {
    const auth = await resolveAuth();
    if (!auth) return;
    if (!silent) setLoading(true);
    setActionError('');
    try {
      const res = await adminListSharedBanks(auth);
      applyList(res);
    } catch (err) {
      const msg = errText(err, '無法重新整理，請稍後再試');
      if (isAuthFailure(msg)) forceLogout(msg);
      else setActionError(msg);
    } finally {
      setLoading(false);
    }
  };

  const viewDetail = async (bank: AdminBankSummary) => {
    if (viewingId) return;
    const auth = await resolveAuth();
    if (!auth) {
      forceLogout('登入憑證已失效，請重新驗證');
      return;
    }
    setViewingId(bank.id);
    setActionError('');
    try {
      setDetail(await adminGetSharedBank(bank.id, auth));
    } catch (err) {
      const msg = errText(err, '無法載入題庫內容');
      if (isAuthFailure(msg)) forceLogout(msg);
      else setActionError(msg);
    } finally {
      setViewingId(null);
    }
  };

  const toggleStatus = async (bank: AdminBankSummary) => {
    if (busyId) return;
    const auth = await resolveAuth();
    if (!auth) {
      forceLogout('登入憑證已失效，請重新驗證');
      return;
    }
    const next: AdminBankStatus = bank.status === 'hidden' ? 'active' : 'hidden';
    setBusyId(bank.id);
    setActionError('');
    try {
      const updated = await adminSetSharedBankStatus(bank.id, next, auth);
      const summary: AdminBankSummary = {
        id: updated.id,
        title: updated.title,
        description: updated.description,
        author: updated.author,
        questionCount: updated.questionCount,
        subjectIds: updated.subjectIds,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
        mine: updated.mine,
        ownerUid: updated.ownerUid,
        ownerEmail: updated.ownerEmail,
        ownerName: updated.ownerName,
        status: updated.status,
      };
      setBanks((prev) => prev.map((b) => (b.id === summary.id ? summary : b)));
      setStats((prev) =>
        prev
          ? {
              ...prev,
              active: prev.active + (next === 'active' ? 1 : -1),
              hidden: prev.hidden + (next === 'hidden' ? 1 : -1),
            }
          : prev,
      );
      setDetail((prev) => (prev && prev.id === summary.id ? { ...prev, status: next } : prev));
      showToast(next === 'hidden' ? '已隱藏題庫，公開廣場不再顯示' : '已恢復公開');
    } catch (err) {
      const msg = errText(err, '操作失敗，請稍後再試');
      if (isAuthFailure(msg)) forceLogout(msg);
      else setActionError(msg);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    const auth = await resolveAuth();
    if (!auth) {
      setDeleteError('登入憑證已失效，請重新驗證');
      return;
    }
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await adminDeleteSharedBank(deleteTarget.id, auth);
      const removedId = deleteTarget.id;
      setBanks((prev) => prev.filter((b) => b.id !== removedId));
      setStats((prev) => {
        if (!prev) return prev;
        const target = deleteTarget;
        return {
          ...prev,
          total: Math.max(0, prev.total - 1),
          active: Math.max(0, prev.active - (target.status === 'active' ? 1 : 0)),
          hidden: Math.max(0, prev.hidden - (target.status === 'hidden' ? 1 : 0)),
          totalQuestions: Math.max(0, prev.totalQuestions - target.questionCount),
        };
      });
      setDetail((prev) => (prev && prev.id === removedId ? null : prev));
      setDeleteTarget(null);
      showToast('已刪除共享題庫');
      void refresh(true);
    } catch (err) {
      setDeleteError(errText(err, '刪除失敗，請稍後再試'));
    } finally {
      setDeleteBusy(false);
    }
  };

  if (!authed) {
    return (
      <Screen title="管理後台">
        <View style={{ paddingHorizontal: 18, marginTop: 10 }}>
          {sync.user && loginLoading ? (
            <Card style={styles.loginCard} testID="admin-account-loading">
              <View style={styles.loginIcon}>
                <Icon name="shield-checkmark-outline" size={30} color={colors.brand} />
              </View>
              <Text style={styles.loginTitle}>正在驗證管理員帳號</Text>
              <Text style={styles.loginText}>
                已登入 {sync.user.email || sync.user.uid}，正在向伺服器確認管理員權限並載入共享題庫管理後台…
              </Text>
              <ActivityIndicator color={colors.brand} />
            </Card>
          ) : (
            <Card style={styles.loginCard} testID="admin-account-gate">
              <View style={[styles.loginIcon, sync.user && accountDenied && { backgroundColor: colors.badSoft }]}>
                <Icon
                  name={sync.user && accountDenied ? 'lock-closed-outline' : 'shield-checkmark-outline'}
                  size={30}
                  color={sync.user && accountDenied ? colors.bad : colors.brand}
                />
              </View>
              <Text style={styles.loginTitle}>
                {!sync.user
                  ? '請先登入管理員帳號'
                  : accountDenied
                    ? '僅限管理員帳號進入'
                    : loginError
                      ? '管理員帳號驗證失敗'
                      : '正在驗證管理員帳號'}
              </Text>
              <Text style={styles.loginText}>
                {!sync.user
                  ? '共享題庫管理後台僅限管理員 Google 帳號登入後使用；管理員名單由伺服器（Cloudflare KV）判定。'
                  : accountDenied
                    ? `目前登入的帳號（${sync.user.email || sync.user.uid}）沒有管理員權限，僅限管理員名單中的 Google 帳號進入。`
                    : loginError
                      ? `目前已登入 ${sync.user.email || sync.user.uid}，但無法載入管理後台。`
                      : '正在向伺服器確認這個 Google 帳號是否為管理員…'}
              </Text>
              {loginError ? (
                <View style={styles.errorBox} testID="admin-login-error">
                  <Icon name="warning-outline" size={16} color={colors.bad} />
                  <Text style={styles.errorText}>{loginError}</Text>
                </View>
              ) : null}
              {!sync.user && sync.configured ? (
                <AppButton
                  variant="brand"
                  size="lg"
                  block
                  icon="logo-google"
                  loading={sync.status === 'signing-in'}
                  onPress={() => void sync.signIn()}
                  testID="admin-google-signin"
                  style={{ marginTop: 8 }}
                >
                  使用 Google 帳號登入
                </AppButton>
              ) : sync.user ? (
                <AppButton
                  variant="brand"
                  size="lg"
                  block
                  icon="refresh-outline"
                  onPress={() => void loadWithAccount()}
                  testID="admin-account-retry"
                  style={{ marginTop: 8 }}
                >
                  重新驗證
                </AppButton>
              ) : (
                <AppButton
                  variant="soft"
                  size="lg"
                  block
                  icon="arrow-back"
                  onPress={() => router.back()}
                  testID="admin-back"
                  style={{ marginTop: 8 }}
                >
                  返回上一頁
                </AppButton>
              )}
              {sync.user ? (
                <AppButton
                  variant="ghost"
                  size="md"
                  block
                  icon="arrow-back"
                  onPress={() => router.back()}
                  testID="admin-back"
                  style={{ marginTop: 8 }}
                >
                  返回上一頁
                </AppButton>
              ) : null}
            </Card>
          )}

          {isWeb ? (
            <Card style={[styles.loginCard, { marginTop: 16 }]} testID="admin-key-fallback">
              <Text style={styles.loginTitle}>網頁版備援：管理員金鑰</Text>
              <Text style={styles.loginText}>
                若未登入管理員 Google 帳號，可在網頁版輸入管理員金鑰登入（僅保留在目前分頁工作階段）。
              </Text>
              <TextInput
                value={keyInput}
                onChangeText={(text) => {
                  setKeyInput(text);
                  setLoginError('');
                }}
                placeholder="管理員金鑰"
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.brand}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                testID="admin-key"
                onSubmitEditing={() => void login()}
              />
              <AppButton
                variant="soft"
                size="lg"
                block
                icon="log-in-outline"
                loading={loginLoading}
                onPress={() => void login()}
                testID="admin-login"
                style={{ marginTop: 14 }}
              >
                以金鑰登入管理後台
              </AppButton>
            </Card>
          ) : null}

          <Text style={styles.loginFoot}>
            非管理員請回到 App；共享題庫廣場位於「我的題庫 → 共享題庫廣場」。
          </Text>
        </View>
      </Screen>
    );
  }

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = banks.filter((b) => {
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    if (!tokens.length) return true;
    const hay = `${b.title} ${b.author} ${b.ownerEmail} ${b.ownerName} ${b.ownerUid} ${b.id}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });

  return (
    <Screen
      title="管理後台"
      right={
        authMode === 'key' ? (
          <IconButton
            name="log-out-outline"
            accessibilityLabel="登出管理後台"
            onPress={logout}
            testID="admin-logout"
          />
        ) : undefined
      }
    >
      <View style={{ paddingHorizontal: 18 }}>
        <Text style={styles.intro}>
          管理所有使用者上傳的共享題庫。隱藏後題庫會從共享廣場與公開 API 消失（匯入者已存在的題目不受影響），恢復後重新公開；刪除則永久移除。
        </Text>

        {actionError ? (
          <View style={styles.errorBox} testID="admin-action-error">
            <Icon name="warning-outline" size={16} color={colors.bad} />
            <Text style={styles.errorText}>{actionError}</Text>
            <Pressable onPress={() => setActionError('')} accessibilityRole="button" hitSlop={8}>
              <Icon name="close" size={16} color={colors.bad} />
            </Pressable>
          </View>
        ) : null}

        {/* Stats */}
        <View style={styles.statsGrid} testID="admin-stats">
          <StatBox label="總分享數" value={stats?.total ?? 0} tone="brand" />
          <StatBox label="公開中" value={stats?.active ?? 0} tone="ok" />
          <StatBox label="已隱藏" value={stats?.hidden ?? 0} tone="bad" />
          <StatBox label="總題數" value={stats?.totalQuestions ?? 0} tone="gold" />
          <StatBox label="分享者" value={stats?.owners ?? 0} tone="accent" />
        </View>

        {/* Controls */}
        <View style={styles.searchBox}>
          <Icon name="search-outline" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="搜尋題庫名稱、作者、帳號 email 或 UID"
            placeholderTextColor={colors.placeholder}
            selectionColor={colors.brand}
            style={styles.searchInput}
            testID="admin-search"
            autoCorrect={false}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="清除搜尋" hitSlop={8}>
              <Icon name="close-circle" size={18} color={colors.chevron} />
            </Pressable>
          ) : null}
        </View>
        <View style={styles.filterRow}>
          <View style={styles.chipWrap}>
            <Chip label="全部" active={statusFilter === 'all'} onPress={() => setStatusFilter('all')} testID="admin-filter-all" />
            <Chip label="公開中" active={statusFilter === 'active'} onPress={() => setStatusFilter('active')} testID="admin-filter-active" />
            <Chip label="已隱藏" active={statusFilter === 'hidden'} onPress={() => setStatusFilter('hidden')} testID="admin-filter-hidden" />
          </View>
          <AppButton
            variant="soft"
            size="sm"
            icon="refresh-outline"
            loading={loading}
            onPress={() => void refresh()}
            testID="admin-refresh"
          >
            重新整理
          </AppButton>
        </View>

        {/* List */}
        {loading && !banks.length ? (
          <Card style={styles.stateCard} testID="admin-loading">
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.stateText}>正在載入共享題庫…</Text>
          </Card>
        ) : filtered.length === 0 ? (
          <Card style={styles.stateCard} testID="admin-empty">
            <View style={styles.loginIcon}>
              <Icon name="file-tray-outline" size={28} color={colors.brand} />
            </View>
            <Text style={styles.stateTitle}>{banks.length ? '找不到符合條件的題庫' : '目前沒有任何共享題庫'}</Text>
            <Text style={styles.stateText}>
              {banks.length ? '試試其他關鍵字或把狀態篩選改回全部。' : '當使用者登入並上傳題庫後，會出現在這裡。'}
            </Text>
          </Card>
        ) : (
          <View style={{ gap: 12, marginTop: 14 }}>
            {filtered.map((b) => {
              const hidden = b.status === 'hidden';
              const busy = busyId === b.id;
              return (
                <Card key={b.id} style={styles.bankCard} testID={`admin-card-${b.id}`}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.cardTitle}>{b.title}</Text>
                      <Text style={styles.cardAuthor}>
                        by {b.author}・{fmtDateTime(b.updatedAt)} 更新
                      </Text>
                    </View>
                    <Tag label={hidden ? '已隱藏' : '公開中'} variant={hidden ? 'bad' : 'ok'} />
                  </View>
                  {b.description ? <Text style={styles.cardDesc}>{b.description}</Text> : null}
                  <View style={styles.ownerBox}>
                    <Icon name="person-outline" size={14} color={colors.muted} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.ownerText} numberOfLines={1}>
                        帳號：{b.ownerEmail || '（無 email）'}
                        {b.ownerName ? `・${b.ownerName}` : ''}
                      </Text>
                      <Text style={styles.uidText} numberOfLines={1}>
                        UID：{b.ownerUid || '（舊資料無 UID）'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.tagRow}>
                    {b.subjectIds.map((id) => {
                      const s = subjectMap[id];
                      return (
                        <Tag
                          key={id}
                          label={shortSubject(id)}
                          bg={s?.tint ?? colors.surfaceMuted}
                          color={s?.color ?? colors.ink2}
                        />
                      );
                    })}
                    <Tag label={`${b.questionCount} 題`} variant="soft" />
                  </View>
                  <Text style={styles.timeText}>
                    建立 {fmtDateTime(b.createdAt)}・ID {b.id.slice(0, 8)}…
                  </Text>
                  <View style={styles.cardActs}>
                    <AppButton
                      variant="soft"
                      size="sm"
                      icon="eye-outline"
                      loading={viewingId === b.id}
                      onPress={() => void viewDetail(b)}
                      testID={`admin-view-${b.id}`}
                    >
                      查看題目
                    </AppButton>
                    <AppButton
                      variant={hidden ? 'brand' : 'ghost'}
                      size="sm"
                      icon={hidden ? 'eye-outline' : 'eye-off-outline'}
                      loading={busy}
                      disabled={busyId !== null && !busy}
                      onPress={() => void toggleStatus(b)}
                      testID={`admin-toggle-${b.id}`}
                    >
                      {hidden ? '恢復公開' : '隱藏'}
                    </AppButton>
                    <AppButton
                      variant="dangerSoft"
                      size="sm"
                      icon="trash-outline"
                      disabled={busyId !== null}
                      onPress={() => {
                        setDeleteError('');
                        setDeleteTarget(b);
                      }}
                      testID={`admin-delete-${b.id}`}
                    >
                      刪除
                    </AppButton>
                  </View>
                </Card>
              );
            })}
          </View>
        )}

        <Text style={styles.footNote}>
          管理操作會立即影響公開 API；KV 列表為 eventually consistent，重新整理后若短暫看到舊資料請稍候再試。
        </Text>
      </View>

      {/* Question detail sheet */}
      <Modal
        visible={!!detail}
        transparent
        animationType="slide"
        onRequestClose={() => setDetail(null)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdrop} onPress={() => setDetail(null)} accessibilityLabel="關閉">
          <Pressable
            style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sheetTitle}>{detail?.title || '題庫內容'}</Text>
                {detail ? (
                  <Text style={styles.sheetSub}>
                    by {detail.author}・{detail.questionCount} 題・{detail.status === 'hidden' ? '已隱藏' : '公開中'}
                  </Text>
                ) : null}
              </View>
              <IconButton
                name="close"
                accessibilityLabel="關閉"
                onPress={() => setDetail(null)}
                testID="admin-detail-close"
                buttonSize={36}
              />
            </View>
            {detail ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 6 }}>
                <View style={styles.detailMeta}>
                  <Text style={styles.detailMetaText}>作者：{detail.author}</Text>
                  <Text style={styles.detailMetaText}>帳號：{detail.ownerEmail || '（無 email）'}</Text>
                  <Text style={styles.detailMetaText}>UID：{detail.ownerUid || '（無）'}</Text>
                  <Text style={styles.detailMetaText}>
                    建立 {fmtDateTime(detail.createdAt)}・更新 {fmtDateTime(detail.updatedAt)}
                  </Text>
                </View>
                {detail.description ? <Text style={styles.detailDesc}>{detail.description}</Text> : null}
                <View style={styles.tagRow}>
                  {detail.subjectIds.map((id) => (
                    <Tag key={id} label={shortSubject(id)} variant="soft" />
                  ))}
                  <Tag label={detail.status === 'hidden' ? '已隱藏' : '公開中'} variant={detail.status === 'hidden' ? 'bad' : 'ok'} />
                </View>
                <View style={{ gap: 12, marginTop: 14 }}>
                  {detail.questions.map((q, idx) => (
                    <View key={idx} style={styles.qCard} testID={`admin-question-${idx}`}>
                      <View style={styles.qHead}>
                        <Text style={styles.qIndex}>第 {idx + 1} 題</Text>
                        <Tag label={shortSubject(q.subjectId)} variant="soft" />
                        {q.topic ? <Tag label={q.topic} variant="gray" /> : null}
                      </View>
                      <Text style={styles.qStem}>{q.question}</Text>
                      {q.options.map((opt, oi) => {
                        const ok = oi === q.answer;
                        return (
                          <View key={oi} style={[styles.optLine, ok && { backgroundColor: colors.okSoft, borderColor: colors.okSoft }]}>
                            <Text style={[styles.optText, ok && { color: colors.ok, fontWeight: '700' }]}>
                              {QUIZ_KEYS[oi]}. {opt}
                              {ok ? '　✓ 正確答案' : ''}
                            </Text>
                          </View>
                        );
                      })}
                      {q.explanation ? (
                        <Text style={styles.qExp}>
                          <Text style={{ fontWeight: '800', color: colors.ink2 }}>解析：</Text>
                          {q.explanation}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => (deleteBusy ? undefined : setDeleteTarget(null))}
        statusBarTranslucent
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => (deleteBusy ? undefined : setDeleteTarget(null))}
          accessibilityLabel="關閉"
        >
          <Pressable
            style={[styles.confirmSheet, { paddingBottom: 22 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.confirmTitle}>永久刪除這份共享題庫？</Text>
            <Text style={styles.confirmBody}>
              {deleteTarget
                ? `「${deleteTarget.title}」將從共享廣場與雲端永久移除，使用者將無法再匯入；已經被匯入到個人題庫的題目不受影響。此操作無法復原。`
                : ''}
            </Text>
            {deleteError ? (
              <View style={styles.errorBox} testID="admin-delete-error">
                <Icon name="warning-outline" size={16} color={colors.bad} />
                <Text style={styles.errorText}>{deleteError}</Text>
              </View>
            ) : null}
            <View style={styles.confirmActs}>
              <AppButton
                variant="ghost"
                style={{ flex: 1 }}
                disabled={deleteBusy}
                onPress={() => setDeleteTarget(null)}
                testID="admin-delete-cancel"
              >
                先不要
              </AppButton>
              <AppButton
                variant="accent"
                style={{ flex: 1 }}
                loading={deleteBusy}
                onPress={() => void confirmDelete()}
                testID="admin-delete-confirm"
              >
                永久刪除
              </AppButton>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  loginCard: { paddingVertical: 26, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center' },
  loginIcon: {
    width: 64,
    height: 64,
    borderRadius: 21,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  loginTitle: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900', color: colors.ink },
  loginText: { fontSize: 13, color: colors.muted, lineHeight: 21, textAlign: 'center', marginTop: 8, marginBottom: 18 },
  input: {
    width: '100%',
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cardAlt,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
  },
  loginFoot: { fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 19, marginTop: 18 },
  intro: { fontSize: 12.5, color: colors.muted, lineHeight: 20, marginTop: 4 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 14 },
  stat: {
    width: '31.4%',
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    alignItems: 'center',
  },
  statNum: { fontFamily: fonts.serif, fontSize: 23, fontWeight: '900', lineHeight: 28 },
  statLabel: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 15,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 10 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1, minWidth: 190 },
  stateCard: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20, marginTop: 16, borderRadius: 22 },
  stateTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  stateText: { fontSize: 13, color: colors.muted, lineHeight: 21, textAlign: 'center', marginTop: 8 },
  bankCard: { padding: 15, borderRadius: 20 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontFamily: fonts.serif, fontSize: 17, fontWeight: '900', color: colors.ink, lineHeight: 24 },
  cardAuthor: { fontSize: 11.5, color: colors.muted, marginTop: 3 },
  cardDesc: { fontSize: 13, color: colors.ink2, lineHeight: 20, marginTop: 8 },
  ownerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.cardAlt,
  },
  ownerText: { fontSize: 12, color: colors.ink2, fontWeight: '600', lineHeight: 17 },
  uidText: { fontSize: 10.5, color: colors.muted, lineHeight: 15, marginTop: 1 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  timeText: { fontSize: 10.5, color: colors.muted, marginTop: 9 },
  cardActs: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  footNote: { fontSize: 11.5, color: colors.muted, lineHeight: 18, textAlign: 'center', marginTop: 18 },

  backdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetHandle: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900', color: colors.ink },
  sheetSub: { fontSize: 12, color: colors.muted, marginTop: 3 },
  detailMeta: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: colors.cardAlt,
    gap: 3,
  },
  detailMetaText: { fontSize: 11.5, color: colors.ink2, lineHeight: 17 },
  detailDesc: { fontSize: 13, color: colors.ink2, lineHeight: 21, marginTop: 10 },
  qCard: {
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 16,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  qHead: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  qIndex: { fontSize: 12.5, fontWeight: '800', color: colors.ink2 },
  qStem: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 22, marginTop: 8, marginBottom: 8 },
  optLine: {
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    backgroundColor: colors.card,
    marginTop: 5,
  },
  optText: { fontSize: 12.5, color: colors.ink2, lineHeight: 18 },
  qExp: { fontSize: 12.5, color: colors.muted, lineHeight: 19, marginTop: 9 },
  confirmSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  confirmTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink, marginBottom: 8 },
  confirmBody: { fontSize: 13.5, color: colors.ink2, lineHeight: 23.5, marginBottom: 18 },
  confirmActs: { flexDirection: 'row', gap: 10 },
});
