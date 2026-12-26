/**
 * 好友與名片：輸入好友代碼加朋友、自訂名片（暱稱／狀態／頭像／主題）、
 * 互相發送「讀書提醒」（App 內通知清單，未讀標記）。
 *
 * 所有操作都需要 Google 登入（Firebase ID token）；未登入時只顯示登入提示。
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/Screen';
import { AppButton, Card, Chip, Icon, IconButton, PageHead, SectionHead } from '@/components/ui';
import {
  FRIEND_EMOJIS,
  FRIEND_LIMITS,
  FRIEND_THEMES,
  FRIEND_THEME_META,
  NUDGE_PRESETS,
  cardTheme,
  formatFriendCodeInput,
  isValidFriendCode,
  normalizeFriendCode,
  normalizeNudgeMessage,
  timeAgo,
  validateFriendCardInput,
  validateNudgeMessage,
  type FriendCard,
  type FriendEmoji,
  type FriendThemeId,
  type FriendsOverview,
} from '@/lib/friends';
import { fonts, type ThemeColors } from '@/lib/theme';
import { getIdToken } from '@/services/googleAuth';
import {
  acceptFriendRequest,
  declineFriendRequest,
  getFriendsOverview,
  markNudgesRead,
  removeFriend,
  sendFriendRequest,
  sendStudyNudge,
  updateFriendCard,
} from '@/services/friends';
import { copyToClipboard } from '@/services/clipboard';
import {
  getFriendNotificationsStatus,
  notifyNewFriendNudges,
  openNotificationSettings,
  sendTestFriendNotification,
  setFriendNotificationsEnabled,
  type FriendNotificationsStatus,
} from '@/services/friendsNotifications';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

function errorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

async function tokenOrThrow(): Promise<string> {
  const token = await getIdToken();
  if (!token) throw new Error('登入狀態已失效，請重新登入 Google 帳號');
  return token;
}

function CardFace({
  card,
  large = false,
  showCode = false,
  onCopyCode,
  copied = false,
  testID,
}: {
  card: Pick<FriendCard, 'displayName' | 'motto' | 'emoji' | 'theme' | 'code'>;
  large?: boolean;
  showCode?: boolean;
  onCopyCode?: () => void;
  copied?: boolean;
  testID?: string;
}) {
  const { dark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const palette = cardTheme(card.theme, dark);
  return (
    <LinearGradient
      colors={palette.colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.face, large && styles.faceLarge, { borderColor: palette.border }]}
      testID={testID}
    >
      <View style={styles.faceTop}>
        <View
          style={[
            styles.faceAvatar,
            large && styles.faceAvatarLarge,
            { backgroundColor: palette.chipBg, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.faceEmoji, large && styles.faceEmojiLarge]}>{card.emoji}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[styles.faceName, large && styles.faceNameLarge, { color: palette.ink }]}
            numberOfLines={1}
          >
            {card.displayName}
          </Text>
          <Text style={[styles.faceMotto, { color: palette.sub }]} numberOfLines={large ? 3 : 2}>
            {card.motto || '一起讀書，一起進步！'}
          </Text>
        </View>
      </View>
      {showCode ? (
        <Pressable
          onPress={onCopyCode}
          disabled={!onCopyCode}
          accessibilityRole={onCopyCode ? 'button' : undefined}
          accessibilityLabel={onCopyCode ? '複製好友代碼' : undefined}
          testID={onCopyCode ? 'my-friend-code-copy' : undefined}
          style={({ pressed }) => [
            styles.faceCodeRow,
            { backgroundColor: palette.chipBg, borderColor: palette.border },
            pressed && onCopyCode ? { opacity: 0.72 } : null,
          ]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.faceCodeLabel, { color: palette.sub }]}>好友代碼</Text>
            {onCopyCode ? (
              <Text style={[styles.faceCodeHint, { color: palette.sub }]}>
                {copied ? '已複製！' : '點一下複製'}
              </Text>
            ) : null}
          </View>
          <View style={styles.faceCodeRight}>
            <Text style={[styles.faceCodeValue, { color: palette.chipInk }]} testID="my-friend-code">
              {card.code}
            </Text>
            {onCopyCode ? (
              <Icon name={copied ? 'checkmark-circle' : 'copy-outline'} size={17} color={palette.chipInk} />
            ) : null}
          </View>
        </Pressable>
      ) : null}
    </LinearGradient>
  );
}

function SmallAvatar({ emoji, theme }: { emoji: FriendEmoji; theme: FriendThemeId }) {
  const { dark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const palette = cardTheme(theme, dark);
  return (
    <View style={[styles.miniAvatar, { backgroundColor: palette.colors[0], borderColor: palette.border }]}>
      <Text style={styles.miniAvatarText}>{emoji}</Text>
    </View>
  );
}

function NotificationCard({
  status,
  busy,
  testing,
  onToggle,
  onTest,
  onOpenSettings,
  style,
}: {
  status: FriendNotificationsStatus;
  busy: boolean;
  testing: boolean;
  onToggle: () => void;
  onTest: () => void;
  onOpenSettings: () => void;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const enabled = status === 'enabled';
  return (
    <View style={style}>
      <SectionHead
        title="背景通知"
        right={
          enabled
            ? '已開啟'
            : status === 'unsupported'
              ? '僅 Android App'
              : status === 'denied'
                ? '需要權限'
                : '未開啟'
        }
      />
      <Card style={styles.notifyCard} testID="friends-notify-card">
        <View style={styles.notifyHead}>
          <View style={[styles.notifyIcon, enabled && { backgroundColor: colors.okSoft }]}>
            <Icon
              name={enabled ? 'notifications' : 'notifications-outline'}
              size={19}
              color={enabled ? colors.ok : colors.brand}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.notifyTitle}>
              {enabled
                ? '背景通知已開啟'
                : status === 'unsupported'
                  ? 'Web 版不支援背景通知'
                  : status === 'denied'
                    ? '需要通知權限'
                    : '在背景收到好友讀書提醒'}
            </Text>
            <Text style={styles.notifyText} testID="friends-notify-status">
              {enabled
                ? '系統會在背景或 App 關閉時定期檢查新提醒（Android 約每 15 分鐘，實際時間由系統排程），點通知可直接開啟好友頁。登入 Google 後才會收到好友提醒。'
                : status === 'unsupported'
                  ? '請在 Android App 的「好友與名片」開啟背景通知；網頁版仍會在此頁與「我的」徽章顯示未讀提醒。'
                  : status === 'denied'
                    ? '尚未允許通知權限，請重新開啟或到系統設定允許 CAPReview 通知。'
                    : '開啟後，即使 App 在背景或關閉，系統也會定期檢查新提醒並發出通知；點通知可直接開啟好友頁。'}
            </Text>
          </View>
        </View>
        {status !== 'unsupported' ? (
          <View style={styles.notifyActs}>
            <AppButton
              variant={enabled ? 'ghost' : 'brand'}
              size="sm"
              icon={enabled ? 'notifications-off-outline' : 'notifications-outline'}
              loading={busy}
              onPress={onToggle}
              testID="friends-notify-toggle"
              style={{ flex: 1 }}
            >
              {enabled ? '關閉背景通知' : '開啟背景通知'}
            </AppButton>
            {status === 'denied' ? (
              <AppButton
                variant="soft"
                size="sm"
                icon="settings-outline"
                onPress={onOpenSettings}
                testID="friends-notify-settings"
              >
                系統設定
              </AppButton>
            ) : null}
          </View>
        ) : null}
        {enabled ? (
          <AppButton
            variant="soft"
            size="sm"
            icon="paper-plane-outline"
            loading={testing}
            disabled={busy || testing}
            onPress={onTest}
            testID="friends-notify-test"
            style={{ marginTop: 8 }}
          >
            傳送測試通知
          </AppButton>
        ) : null}
      </Card>
    </View>
  );
}

export default function FriendsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { sync, showToast } = useStore();

  const [overviewState, setOverviewState] = useState<{ uid: string; data: FriendsOverview } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notifyStatus, setNotifyStatus] = useState<FriendNotificationsStatus>('disabled');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [testingNotification, setTestingNotification] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMotto, setEditMotto] = useState('');
  const [editEmoji, setEditEmoji] = useState<FriendEmoji>(FRIEND_EMOJIS[0]);
  const [editTheme, setEditTheme] = useState<FriendThemeId>('teal');
  const [editError, setEditError] = useState('');
  const [savingCard, setSavingCard] = useState(false);

  const [nudgeTarget, setNudgeTarget] = useState<FriendCard | null>(null);
  const [nudgeMessage, setNudgeMessage] = useState<string>(NUDGE_PRESETS[0]);
  const [nudgeError, setNudgeError] = useState('');
  const [sendingNudge, setSendingNudge] = useState(false);

  const [detail, setDetail] = useState<FriendCard | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [detailError, setDetailError] = useState('');

  const loadOverview = useCallback(
    async (silent = false): Promise<FriendsOverview | null> => {
      const uid = sync.user?.uid;
      if (!uid) return null;
      if (!silent) setLoading(true);
      setError('');
      try {
        const token = await getIdToken();
        if (!token) throw new Error('登入狀態已失效，請重新登入 Google 帳號');
        const data = await getFriendsOverview(token);
        setOverviewState({ uid, data });
        void notifyNewFriendNudges(data);
        return data;
      } catch (err) {
        setError(errorText(err, '無法載入好友資料，請稍後再試'));
        return null;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [sync.user],
  );

  const overview = overviewState && sync.user && overviewState.uid === sync.user.uid ? overviewState.data : null;

  useEffect(() => {
    if (!sync.user) return;
    const timer = setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => clearTimeout(timer);
  }, [sync.user, loadOverview]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void getFriendNotificationsStatus()
        .then(setNotifyStatus)
        .catch(() => setNotifyStatus('disabled'));
    }, 0);
    return () => clearTimeout(timer);
  }, [sync.user]);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const copyFriendCode = async (code: string) => {
    const ok = await copyToClipboard(code);
    if (!ok) {
      showToast('複製失敗，請再試一次');
      return;
    }
    setCopiedCode(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedCode(false), 2000);
    showToast(`已複製好友代碼 ${code}`);
  };

  const toggleNotifications = async () => {
    if (notifyBusy) return;
    setNotifyBusy(true);
    try {
      const turningOn = notifyStatus !== 'enabled';
      const next = await setFriendNotificationsEnabled(turningOn);
      setNotifyStatus(next);
      if (next === 'enabled') showToast('已開啟背景通知');
      else if (next === 'denied') showToast('請允許通知權限才能接收背景提醒');
      else if (turningOn) showToast('無法開啟背景通知，請稍後再試');
      else showToast('已關閉背景通知');
    } catch {
      showToast('無法更新背景通知設定');
    } finally {
      setNotifyBusy(false);
    }
  };

  const testNotification = async () => {
    if (testingNotification) return;
    setTestingNotification(true);
    try {
      const ok = await sendTestFriendNotification();
      showToast(ok ? '已送出測試通知' : '無法送出測試通知，請確認通知權限');
    } catch {
      showToast('無法送出測試通知');
    } finally {
      setTestingNotification(false);
    }
  };

  const addFriend = async () => {
    if (busy) return;
    const raw = normalizeFriendCode(codeInput);
    setCodeError('');
    if (!isValidFriendCode(raw)) {
      setCodeError('請輸入 8 碼好友代碼（例如 ABCD-EFGH）');
      return;
    }
    setBusy('request');
    try {
      const token = await tokenOrThrow();
      const res = await sendFriendRequest(raw, token);
      setCodeInput('');
      if (res.status === 'accepted') {
        showToast(`${res.card?.displayName || '對方'} 已成為你的好友`);
      } else {
        showToast(`已送出好友邀請給 ${res.card?.displayName || '對方'}`);
      }
      setActionError('');
      await loadOverview(true);
    } catch (err) {
      const msg = errorText(err, '無法送出好友邀請');
      setCodeError(msg);
      showToast(msg);
    } finally {
      setBusy(null);
    }
  };

  const friendAction = async (
    key: string,
    fn: (token: string) => Promise<void>,
    successMessage: string,
  ) => {
    if (busy) return;
    setBusy(key);
    setActionError('');
    try {
      const token = await tokenOrThrow();
      await fn(token);
      showToast(successMessage);
      await loadOverview(true);
    } catch (err) {
      const msg = errorText(err, '操作失敗，請稍後再試');
      setActionError(msg);
      showToast(msg);
    } finally {
      setBusy(null);
    }
  };

  const markRead = async (id?: string) => {
    if (busy) return;
    const uid = sync.user?.uid;
    if (!uid) return;
    setBusy(id ? `read:${id}` : 'read:all');
    setActionError('');
    try {
      const token = await tokenOrThrow();
      await markNudgesRead(token, id);
      setOverviewState((prev) =>
        prev && prev.uid === uid
          ? {
              ...prev,
              data: {
                ...prev.data,
                nudges: prev.data.nudges.map((n) => (!id || n.id === id ? { ...n, read: true } : n)),
                unread: id ? prev.data.nudges.filter((n) => !n.read && n.id !== id).length : 0,
              },
            }
          : prev,
      );
    } catch (err) {
      const msg = errorText(err, '無法更新提醒狀態');
      setActionError(msg);
      showToast(msg);
    } finally {
      setBusy(null);
    }
  };

  const openCardEdit = () => {
    if (!overview) return;
    setEditName(overview.card.displayName);
    setEditMotto(overview.card.motto);
    setEditEmoji(overview.card.emoji);
    setEditTheme(overview.card.theme);
    setEditError('');
    setEditOpen(true);
  };

  const saveCard = async () => {
    if (savingCard) return;
    const uid = sync.user?.uid;
    if (!uid) return;
    const input = { displayName: editName, motto: editMotto, emoji: editEmoji, theme: editTheme };
    const validation = validateFriendCardInput(input);
    if (validation) {
      setEditError(validation);
      return;
    }
    setSavingCard(true);
    setEditError('');
    try {
      const token = await tokenOrThrow();
      const updated = await updateFriendCard(input, token);
      setOverviewState((prev) =>
        prev && prev.uid === uid ? { ...prev, data: { ...prev.data, card: updated } } : prev,
      );
      setEditOpen(false);
      showToast('名片已更新');
    } catch (err) {
      setEditError(errorText(err, '無法儲存名片，請稍後再試'));
    } finally {
      setSavingCard(false);
    }
  };

  const openNudge = (friend: FriendCard) => {
    setDetail(null);
    setNudgeTarget(friend);
    setNudgeMessage(NUDGE_PRESETS[0]);
    setNudgeError('');
  };

  const sendNudge = async () => {
    if (!nudgeTarget || sendingNudge) return;
    const validation = validateNudgeMessage(nudgeMessage);
    if (validation) {
      setNudgeError(validation);
      return;
    }
    setSendingNudge(true);
    setNudgeError('');
    try {
      const token = await tokenOrThrow();
      const name = nudgeTarget.displayName;
      await sendStudyNudge(nudgeTarget.uid, normalizeNudgeMessage(nudgeMessage), token);
      setNudgeTarget(null);
      showToast(`已提醒 ${name} 讀書`);
      await loadOverview(true);
    } catch (err) {
      setNudgeError(errorText(err, '無法送出提醒，請稍後再試'));
    } finally {
      setSendingNudge(false);
    }
  };

  const openDetail = (friend: FriendCard) => {
    setDetail(friend);
    setConfirmRemove(false);
    setDetailError('');
  };

  const confirmRemoveFriend = async () => {
    if (!detail || removing) return;
    setRemoving(true);
    setDetailError('');
    try {
      const token = await tokenOrThrow();
      const name = detail.displayName;
      await removeFriend(detail.uid, token);
      setDetail(null);
      setConfirmRemove(false);
      showToast(`已移除好友 ${name}`);
      await loadOverview(true);
    } catch (err) {
      setDetailError(errorText(err, '無法移除好友，請稍後再試'));
    } finally {
      setRemoving(false);
    }
  };

  const head = (
    <PageHead title="好友與名片" subtitle="用好友代碼加朋友、自訂你的名片，互相提醒讀書。" />
  );

  if (!sync.configured) {
    return (
      <Screen>
        {head}
        <View style={{ paddingHorizontal: 18 }}>
          <Card style={styles.gateCard} testID="friends-setup-gate">
            <View style={styles.gateIcon}>
              <Icon name="people-outline" size={28} color={colors.brand} />
            </View>
            <Text style={styles.gateTitle}>好友功能需要 Google 登入</Text>
            <Text style={styles.gateText}>
              目前版本尚未設定 Firebase 登入。完成同步設定後，就能用好友代碼加朋友、自訂名片並互相提醒讀書。
            </Text>
            <AppButton
              variant="brand"
              size="lg"
              block
              icon="settings-outline"
              onPress={() => router.push('/sync')}
              testID="friends-setup"
            >
              查看同步設定
            </AppButton>
          </Card>
        </View>
      </Screen>
    );
  }

  if (!sync.user) {
    return (
      <Screen>
        {head}
        <View style={{ paddingHorizontal: 18 }}>
          {!sync.authReady ? (
            <Card style={styles.gateCard} testID="friends-auth-loading">
              <ActivityIndicator color={colors.brand} />
              <Text style={styles.loadingText}>正在確認登入狀態…</Text>
            </Card>
          ) : (
            <>
            <Card style={styles.gateCard} testID="friends-login-gate">
              <View style={styles.gateIcon}>
                <Icon name="people-outline" size={28} color={colors.brand} />
              </View>
              <Text style={styles.gateTitle}>先登入 Google 帳號</Text>
              <Text style={styles.gateText}>
                好友代碼、自訂名片與讀書提醒都會綁定你的 Google 帳號；登入後換裝置也能找到同一群好友。Email
                不會顯示在名片上。
              </Text>
              {sync.error ? (
                <View style={styles.errorBox} testID="friends-login-error">
                  <Icon name="warning-outline" size={15} color={colors.bad} />
                  <Text style={styles.errorText}>{sync.error}</Text>
                </View>
              ) : null}
              <AppButton
                variant="brand"
                size="lg"
                block
                icon="logo-google"
                loading={sync.status === 'signing-in'}
                onPress={() => void sync.signIn()}
                testID="friends-login"
              >
                使用 Google 帳號登入
              </AppButton>
              <Text style={styles.gateHint}>名片只會顯示你設定的暱稱、狀態、頭像與主題，不會公開學習紀錄。</Text>
            </Card>
            <NotificationCard
              status={notifyStatus}
              busy={notifyBusy}
              testing={testingNotification}
              onToggle={() => void toggleNotifications()}
              onTest={() => void testNotification()}
              onOpenSettings={() => void openNotificationSettings()}
              style={{ marginTop: 16 }}
            />
            </>
          )}
        </View>
      </Screen>
    );
  }

  const previewCard = {
    displayName: editName.trim() || '你的暱稱',
    motto: editMotto.trim(),
    emoji: editEmoji,
    theme: editTheme,
    code: overview?.card.code || 'XXXX-XXXX',
  };

  return (
    <Screen>
      {head}
      <View style={{ paddingHorizontal: 18 }}>
        {overview && (actionError || error) ? (
          <View style={styles.bannerError} testID="friends-action-error">
            <Icon name="warning-outline" size={16} color={colors.bad} />
            <Text style={styles.bannerErrorText}>{actionError || error}</Text>
            <Pressable
              onPress={() => {
                setActionError('');
                void loadOverview(true);
              }}
              accessibilityRole="button"
              testID="friends-inline-retry"
            >
              <Text style={styles.linkText}>重試</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !overview ? (
          <Card style={styles.centerCard} testID="friends-loading">
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.loadingText}>正在載入好友與名片…</Text>
          </Card>
        ) : null}

        {!loading && !overview && error ? (
          <Card style={styles.centerCard} testID="friends-error">
            <Icon name="cloud-offline-outline" size={32} color={colors.bad} />
            <Text style={styles.errorTitle}>無法載入好友資料</Text>
            <Text style={styles.errorBody}>{error}</Text>
            <AppButton
              variant="brand"
              size="sm"
              icon="refresh-outline"
              onPress={() => void loadOverview()}
              testID="friends-retry"
            >
              重新整理
            </AppButton>
          </Card>
        ) : null}

        {overview ? (
          <>
            {/* My card */}
            <View style={{ marginTop: 16 }}>
              <CardFace
                card={overview.card}
                large
                showCode
                onCopyCode={() => void copyFriendCode(overview.card.code)}
                copied={copiedCode}
                testID="my-friend-card"
              />
              <View style={styles.myCardActs}>
                <Text style={styles.myCardHint}>把好友代碼給朋友，對方輸入就能邀請你。</Text>
                <AppButton
                  variant="brand"
                  size="sm"
                  icon="create-outline"
                  onPress={openCardEdit}
                  testID="card-edit"
                >
                  編輯名片
                </AppButton>
              </View>
            </View>

            <NotificationCard
              status={notifyStatus}
              busy={notifyBusy}
              testing={testingNotification}
              onToggle={() => void toggleNotifications()}
              onTest={() => void testNotification()}
              onOpenSettings={() => void openNotificationSettings()}
              style={{ marginTop: 24 }}
            />

            {/* Add friend */}
            <View style={{ marginTop: 24 }}>
              <SectionHead title="新增好友" right="輸入好友代碼" />
              <Card style={styles.addCard}>
                <View style={styles.addRow}>
                  <TextInput
                    testID="friend-code-input"
                    value={codeInput}
                    onChangeText={(text) => {
                      setCodeInput(formatFriendCodeInput(text));
                      if (codeError) setCodeError('');
                    }}
                    placeholder="ABCD-EFGH"
                    placeholderTextColor={colors.placeholder}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={9}
                    style={[styles.input, styles.codeField]}
                    onSubmitEditing={() => void addFriend()}
                    returnKeyType="send"
                    accessibilityLabel="好友代碼"
                  />
                  <AppButton
                    variant="brand"
                    icon="person-add-outline"
                    loading={busy === 'request'}
                    disabled={!codeInput.trim() || !!busy}
                    onPress={() => void addFriend()}
                    testID="friend-add-submit"
                  >
                    送出邀請
                  </AppButton>
                </View>
                {codeError ? (
                  <View style={styles.errorBox} testID="friend-add-error">
                    <Icon name="warning-outline" size={15} color={colors.bad} />
                    <Text style={styles.errorText}>{codeError}</Text>
                  </View>
                ) : null}
                <Text style={styles.hintText}>
                  對方會收到好友邀請；如果對方先前已邀請你，會直接成為好友。
                </Text>
              </Card>
            </View>

            {/* Incoming requests */}
            {overview.incoming.length > 0 ? (
              <View style={{ marginTop: 24 }}>
                <SectionHead title="好友邀請" right={`${overview.incoming.length} 則`} />
                <Card style={{ overflow: 'hidden' }}>
                  {overview.incoming.map((item, i) => (
                    <View
                      key={item.card.uid}
                      style={[styles.reqRow, i < overview.incoming.length - 1 && styles.rowBorder]}
                      testID={`friend-request-${item.card.uid}`}
                    >
                      <SmallAvatar emoji={item.card.emoji} theme={item.card.theme} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.reqName} numberOfLines={1}>
                          {item.card.displayName}
                        </Text>
                        <Text style={styles.reqSub} numberOfLines={1}>
                          {item.card.motto || '想和你成為好友'}
                        </Text>
                        <Text style={styles.metaText}>{timeAgo(item.requestedAt)}送出邀請</Text>
                      </View>
                      <View style={styles.reqActs}>
                        <AppButton
                          variant="ghost"
                          size="sm"
                          loading={busy === `decline:${item.card.uid}`}
                          disabled={!!busy}
                          onPress={() =>
                            void friendAction(
                              `decline:${item.card.uid}`,
                              (token) => declineFriendRequest(item.card.uid, token),
                              '已拒絕好友邀請',
                            )
                          }
                          testID={`friend-decline-${item.card.uid}`}
                        >
                          拒絕
                        </AppButton>
                        <AppButton
                          variant="brand"
                          size="sm"
                          loading={busy === `accept:${item.card.uid}`}
                          disabled={!!busy}
                          onPress={() =>
                            void friendAction(
                              `accept:${item.card.uid}`,
                              (token) => acceptFriendRequest(item.card.uid, token),
                              `已與 ${item.card.displayName} 成為好友`,
                            )
                          }
                          testID={`friend-accept-${item.card.uid}`}
                        >
                          接受
                        </AppButton>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {/* Outgoing requests */}
            {overview.outgoing.length > 0 ? (
              <View style={{ marginTop: 24 }}>
                <SectionHead title="等待對方確認" right={`${overview.outgoing.length} 則`} />
                <Card style={{ overflow: 'hidden' }}>
                  {overview.outgoing.map((item, i) => (
                    <View
                      key={item.card.uid}
                      style={[styles.reqRow, i < overview.outgoing.length - 1 && styles.rowBorder]}
                      testID={`friend-outgoing-${item.card.uid}`}
                    >
                      <SmallAvatar emoji={item.card.emoji} theme={item.card.theme} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.reqName} numberOfLines={1}>
                          {item.card.displayName}
                        </Text>
                        <Text style={styles.reqSub} numberOfLines={1}>
                          {item.card.motto || '等待對方確認好友邀請'}
                        </Text>
                        <Text style={styles.metaText}>{timeAgo(item.requestedAt)}送出邀請</Text>
                      </View>
                      <AppButton
                        variant="ghost"
                        size="sm"
                        loading={busy === `cancel:${item.card.uid}`}
                        disabled={!!busy}
                        onPress={() =>
                          void friendAction(
                            `cancel:${item.card.uid}`,
                            (token) => declineFriendRequest(item.card.uid, token),
                            '已取消好友邀請',
                          )
                        }
                        testID={`friend-cancel-${item.card.uid}`}
                      >
                        取消邀請
                      </AppButton>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {/* Nudges inbox */}
            <View style={{ marginTop: 24 }}>
              <View style={styles.secRow}>
                <Text style={styles.secTitle}>讀書提醒</Text>
                <View style={styles.secRight}>
                  <Text style={styles.secMeta} testID="nudges-unread-count">
                    {overview.unread > 0 ? `${overview.unread} 則未讀` : '沒有未讀'}
                  </Text>
                  {overview.unread > 0 ? (
                    <Pressable
                      onPress={() => void markRead()}
                      disabled={!!busy}
                      accessibilityRole="button"
                      testID="nudges-read-all"
                      style={({ pressed }) => [styles.readAllBtn, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={styles.readAllText}>
                        {busy === 'read:all' ? '更新中…' : '全部已讀'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
              <Card style={{ overflow: 'hidden' }}>
                {overview.nudges.length === 0 ? (
                  <Text style={styles.emptyInline} testID="nudges-empty">
                    還沒有收到讀書提醒。加好友後，可以互相提醒一起讀書！
                  </Text>
                ) : (
                  overview.nudges.map((n, i) => (
                    <View
                      key={n.id}
                      style={[
                        styles.nudgeRow,
                        i < overview.nudges.length - 1 && styles.rowBorder,
                        !n.read && { backgroundColor: colors.goldSoft },
                      ]}
                      testID={`nudge-${n.id}`}
                    >
                      <SmallAvatar emoji={n.fromEmoji} theme={n.fromTheme} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.nudgeHead}>
                          <Text style={styles.nudgeFrom} numberOfLines={1}>
                            {n.fromName} 提醒你讀書
                          </Text>
                          {!n.read ? <View style={styles.unreadDot} testID={`nudge-unread-${n.id}`} /> : null}
                        </View>
                        <Text style={styles.nudgeMsg}>{n.message}</Text>
                        <View style={styles.nudgeFoot}>
                          <Text style={styles.nudgeTime}>{timeAgo(n.createdAt)}</Text>
                          {!n.read ? (
                            <Pressable
                              onPress={() => void markRead(n.id)}
                              disabled={!!busy}
                              accessibilityRole="button"
                              testID={`nudge-read-${n.id}`}
                              style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                            >
                              <Text style={styles.markReadText}>
                                {busy === `read:${n.id}` ? '更新中…' : '標記已讀'}
                              </Text>
                            </Pressable>
                          ) : (
                            <Text style={styles.readTag}>已讀</Text>
                          )}
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </Card>
            </View>

            {/* Friends */}
            <View style={{ marginTop: 24 }}>
              <SectionHead title="我的好友" right={`${overview.friends.length} 位`} />
              {overview.friends.length === 0 ? (
                <Card style={styles.emptyCard}>
                  <Text style={styles.emptyInline} testID="friends-empty">
                    還沒有好友，輸入好友代碼邀請同學一起讀書吧。
                  </Text>
                </Card>
              ) : (
                <Card style={{ overflow: 'hidden' }}>
                  {overview.friends.map((friend, i) => (
                    <View
                      key={friend.uid}
                      style={[styles.friendRow, i < overview.friends.length - 1 && styles.rowBorder]}
                      testID={`friend-row-${friend.uid}`}
                    >
                      <Pressable
                        onPress={() => openDetail(friend)}
                        accessibilityRole="button"
                        testID={`friend-open-${friend.uid}`}
                        style={({ pressed }) => [styles.friendMain, pressed && { opacity: 0.72 }]}
                      >
                        <SmallAvatar emoji={friend.emoji} theme={friend.theme} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.friendName} numberOfLines={1}>
                            {friend.displayName}
                          </Text>
                          <Text style={styles.friendMotto} numberOfLines={1}>
                            {friend.motto || '一起讀書，一起進步！'}
                          </Text>
                        </View>
                      </Pressable>
                      <AppButton
                        variant="soft"
                        size="sm"
                        icon="notifications-outline"
                        onPress={() => openNudge(friend)}
                        testID={`friend-nudge-${friend.uid}`}
                      >
                        提醒
                      </AppButton>
                    </View>
                  ))}
                </Card>
              )}
            </View>

            <Text style={styles.footNote}>
              讀書提醒會出現在對方的「讀書提醒」清單；目前是 App 內提醒，不會跳出系統推播。好友關係與名片儲存在雲端，換裝置登入同一
              Google 帳號即可同步。
            </Text>
          </>
        ) : null}
      </View>

      {/* Edit card sheet */}
      <Modal
        visible={editOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!savingCard) setEditOpen(false);
        }}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable
            style={styles.backdropFill}
            onPress={() => {
              if (!savingCard) setEditOpen(false);
            }}
          >
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>編輯名片</Text>
                  <Text style={styles.sheetSub}>好友會看到這張名片，Email 不會顯示</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => {
                    if (!savingCard) setEditOpen(false);
                  }}
                  testID="card-edit-close"
                  buttonSize={36}
                />
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 6 }}
              >
                <View style={styles.previewWrap}>
                  <CardFace
                    card={previewCard}
                    large
                    showCode
                    onCopyCode={() => void copyFriendCode(previewCard.code)}
                    copied={copiedCode}
                  />
                </View>
                <Text style={styles.fieldLabel}>暱稱</Text>
                <TextInput
                  testID="card-name-input"
                  value={editName}
                  onChangeText={(text) => {
                    setEditName(text);
                    if (editError) setEditError('');
                  }}
                  placeholder="你的暱稱"
                  placeholderTextColor={colors.placeholder}
                  maxLength={FRIEND_LIMITS.displayName}
                  style={styles.input}
                  accessibilityLabel="名片暱稱"
                />
                <Text style={styles.fieldLabel}>狀態／座右銘（選填）</Text>
                <TextInput
                  testID="card-motto-input"
                  value={editMotto}
                  onChangeText={(text) => {
                    setEditMotto(text);
                    if (editError) setEditError('');
                  }}
                  placeholder="例如：會考 5A++，每天讀 30 分鐘"
                  placeholderTextColor={colors.placeholder}
                  maxLength={FRIEND_LIMITS.motto}
                  style={styles.input}
                  accessibilityLabel="名片狀態"
                />
                <Text style={styles.fieldLabel}>頭像</Text>
                <View style={styles.emojiWrap}>
                  {FRIEND_EMOJIS.map((emoji, idx) => {
                    const on = editEmoji === emoji;
                    return (
                      <Pressable
                        key={emoji}
                        testID={`card-emoji-${idx}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => {
                          setEditEmoji(emoji);
                          if (editError) setEditError('');
                        }}
                        style={[styles.emojiOpt, on && { borderColor: colors.brand, backgroundColor: colors.brandSoft }]}
                      >
                        <Text style={styles.emojiOptText}>{emoji}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.fieldLabel}>名片主題</Text>
                <View style={styles.chipWrap}>
                  {FRIEND_THEMES.map((theme) => (
                    <Chip
                      key={theme}
                      label={FRIEND_THEME_META[theme].label}
                      active={editTheme === theme}
                      onPress={() => {
                        setEditTheme(theme);
                        if (editError) setEditError('');
                      }}
                      testID={`card-theme-${theme}`}
                    />
                  ))}
                </View>
                {editError ? (
                  <View style={[styles.errorBox, { marginTop: 12 }]} testID="card-edit-error">
                    <Icon name="warning-outline" size={15} color={colors.bad} />
                    <Text style={styles.errorText}>{editError}</Text>
                  </View>
                ) : null}
                <View style={[styles.modalActs, { marginTop: 16 }]}>
                  <AppButton
                    variant="ghost"
                    style={{ flex: 1 }}
                    disabled={savingCard}
                    onPress={() => setEditOpen(false)}
                    testID="card-edit-cancel"
                  >
                    先不要
                  </AppButton>
                  <AppButton
                    variant="accent"
                    style={{ flex: 1 }}
                    icon="checkmark-outline"
                    loading={savingCard}
                    onPress={() => void saveCard()}
                    testID="card-save"
                  >
                    儲存名片
                  </AppButton>
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Nudge sheet */}
      <Modal
        visible={!!nudgeTarget}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!sendingNudge) setNudgeTarget(null);
        }}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.backdrop}
        >
          <Pressable
            style={styles.backdropFill}
            onPress={() => {
              if (!sendingNudge) setNudgeTarget(null);
            }}
          >
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>提醒好友讀書</Text>
                  <Text style={styles.sheetSub}>
                    通知 {nudgeTarget?.displayName || '好友'} 一起讀書，對方會在「讀書提醒」看到
                  </Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => {
                    if (!sendingNudge) setNudgeTarget(null);
                  }}
                  testID="nudge-close"
                  buttonSize={36}
                />
              </View>
              <Text style={styles.fieldLabel}>快速訊息</Text>
              <View style={styles.chipWrap}>
                {NUDGE_PRESETS.map((preset, i) => (
                  <Chip
                    key={preset}
                    label={preset}
                    active={nudgeMessage === preset}
                    onPress={() => {
                      setNudgeMessage(preset);
                      if (nudgeError) setNudgeError('');
                    }}
                    testID={`nudge-preset-${i}`}
                  />
                ))}
              </View>
              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>提醒內容</Text>
              <TextInput
                testID="nudge-message-input"
                value={nudgeMessage}
                onChangeText={(text) => {
                  setNudgeMessage(text);
                  if (nudgeError) setNudgeError('');
                }}
                placeholder="輸入想對好友說的話"
                placeholderTextColor={colors.placeholder}
                maxLength={FRIEND_LIMITS.nudgeMessage}
                style={styles.input}
                accessibilityLabel="讀書提醒內容"
              />
              <View style={styles.counterRow}>
                {nudgeError ? (
                  <View style={styles.errorBoxFlex} testID="nudge-error">
                    <Icon name="warning-outline" size={15} color={colors.bad} />
                    <Text style={styles.errorText}>{nudgeError}</Text>
                  </View>
                ) : (
                  <Text style={styles.hintText}>好友只能透過好友提醒收到，不會公開顯示。</Text>
                )}
                <Text style={styles.counterText}>
                  {nudgeMessage.trim().length}/{FRIEND_LIMITS.nudgeMessage}
                </Text>
              </View>
              <View style={[styles.modalActs, { marginTop: 14 }]}>
                <AppButton
                  variant="ghost"
                  style={{ flex: 1 }}
                  disabled={sendingNudge}
                  onPress={() => setNudgeTarget(null)}
                  testID="nudge-cancel"
                >
                  先不要
                </AppButton>
                <AppButton
                  variant="accent"
                  style={{ flex: 1 }}
                  icon="paper-plane-outline"
                  loading={sendingNudge}
                  disabled={!nudgeMessage.trim()}
                  onPress={() => void sendNudge()}
                  testID="nudge-send"
                >
                  送出提醒
                </AppButton>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Friend detail sheet */}
      <Modal
        visible={!!detail}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!removing) setDetail(null);
        }}
        statusBarTranslucent
      >
        <View style={styles.backdrop}>
          <Pressable
            style={styles.backdropFill}
            onPress={() => {
              if (!removing) setDetail(null);
            }}
          >
            <Pressable
              style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>好友名片</Text>
                  <Text style={styles.sheetSub}>點「提醒讀書」鼓勵對方，或移除好友</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => {
                    if (!removing) setDetail(null);
                  }}
                  testID="friend-detail-close"
                  buttonSize={36}
                />
              </View>
              {detail ? (
                <>
                  <CardFace card={detail} large />
                  {detailError ? (
                    <View style={[styles.errorBox, { marginTop: 12 }]} testID="friend-detail-error">
                      <Icon name="warning-outline" size={15} color={colors.bad} />
                      <Text style={styles.errorText}>{detailError}</Text>
                    </View>
                  ) : null}
                  {!confirmRemove ? (
                    <View style={[styles.modalActs, { marginTop: 16 }]}>
                      <AppButton
                        variant="dangerSoft"
                        style={{ flex: 1 }}
                        icon="person-remove-outline"
                        disabled={!!busy || removing}
                        onPress={() => {
                          setConfirmRemove(true);
                          setDetailError('');
                        }}
                        testID="friend-detail-remove"
                      >
                        移除好友
                      </AppButton>
                      <AppButton
                        variant="accent"
                        style={{ flex: 1 }}
                        icon="notifications-outline"
                        onPress={() => openNudge(detail)}
                        testID="friend-detail-nudge"
                      >
                        提醒讀書
                      </AppButton>
                    </View>
                  ) : (
                    <View style={styles.confirmBox} testID="friend-remove-confirm-box">
                      <Text style={styles.confirmText}>
                        確定要移除 {detail.displayName} 嗎？移除後不會再收到彼此的讀書提醒。
                      </Text>
                      <View style={styles.modalActs}>
                        <AppButton
                          variant="ghost"
                          style={{ flex: 1 }}
                          disabled={removing}
                          onPress={() => setConfirmRemove(false)}
                          testID="friend-remove-cancel"
                        >
                          先不要
                        </AppButton>
                        <AppButton
                          variant="dangerSoft"
                          style={{ flex: 1 }}
                          loading={removing}
                          onPress={() => void confirmRemoveFriend()}
                          testID="friend-remove-confirm"
                        >
                          確認移除
                        </AppButton>
                      </View>
                    </View>
                  )}
                </>
              ) : null}
            </Pressable>
          </Pressable>
        </View>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  gateCard: {
    marginTop: 16,
    padding: 22,
    alignItems: 'center',
  },
  gateIcon: {
    width: 64,
    height: 64,
    borderRadius: 21,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  gateTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '900',
    color: colors.ink,
    textAlign: 'center',
  },
  gateText: {
    fontSize: 13,
    color: colors.ink2,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  gateHint: {
    fontSize: 11.5,
    color: colors.muted,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 12,
  },
  centerCard: {
    marginTop: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  errorTitle: {
    fontFamily: fonts.serif,
    fontSize: 17,
    fontWeight: '900',
    color: colors.ink,
  },
  errorBody: {
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 4,
  },
  loadingText: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 10,
  },
  bannerError: {
    marginTop: 14,
    padding: 11,
    borderRadius: 14,
    backgroundColor: colors.badSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerErrorText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 19,
    color: colors.bad,
    fontWeight: '600',
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.brand,
  },
  face: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  faceLarge: {
    borderRadius: 24,
    padding: 20,
  },
  faceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  faceAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  faceAvatarLarge: {
    width: 62,
    height: 62,
    borderRadius: 20,
  },
  faceEmoji: {
    fontSize: 25,
  },
  faceEmojiLarge: {
    fontSize: 33,
  },
  faceName: {
    fontFamily: fonts.serif,
    fontSize: 17,
    fontWeight: '900',
    lineHeight: 23,
  },
  faceNameLarge: {
    fontSize: 21,
    lineHeight: 28,
  },
  faceMotto: {
    fontSize: 12.5,
    lineHeight: 19,
    marginTop: 3,
  },
  faceCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1,
  },
  faceCodeLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  faceCodeHint: {
    fontSize: 10,
    fontWeight: '600',
    opacity: 0.82,
    marginTop: 1,
  },
  faceCodeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexShrink: 0,
  },
  faceCodeValue: {
    fontFamily: fonts.mono,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  myCardActs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  myCardHint: {
    flex: 1,
    fontSize: 11.5,
    color: colors.muted,
    lineHeight: 17,
  },
  notifyCard: {
    padding: 14,
  },
  notifyHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  notifyIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notifyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.ink,
  },
  notifyText: {
    fontSize: 12,
    lineHeight: 19,
    color: colors.muted,
    marginTop: 3,
  },
  notifyActs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  addCard: {
    padding: 14,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 13,
    backgroundColor: colors.card,
    color: colors.ink,
    fontSize: 14.5,
  },
  codeField: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.mono,
    letterSpacing: 1.5,
    fontSize: 16,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  errorBoxFlex: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: colors.bad,
    fontWeight: '600',
  },
  hintText: {
    flex: 1,
    fontSize: 11.5,
    color: colors.muted,
    lineHeight: 17,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  miniAvatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  miniAvatarText: {
    fontSize: 21,
  },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  reqName: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.ink,
  },
  reqSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  metaText: {
    fontSize: 10.5,
    color: colors.muted,
    marginTop: 2,
  },
  reqActs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  secRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  secTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: colors.ink,
  },
  secRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secMeta: {
    fontSize: 12,
    color: colors.muted,
  },
  readAllBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.brandSoft,
  },
  readAllText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.brand,
  },
  emptyCard: {
    paddingVertical: 22,
    paddingHorizontal: 18,
  },
  emptyInline: {
    fontSize: 12.5,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 21,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  nudgeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  nudgeHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nudgeFrom: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: colors.accent,
    flexShrink: 0,
  },
  nudgeMsg: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.ink2,
    marginTop: 3,
  },
  nudgeFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 6,
  },
  nudgeTime: {
    fontSize: 10.5,
    color: colors.muted,
  },
  markReadText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: colors.brand,
  },
  readTag: {
    fontSize: 10.5,
    color: colors.muted,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  friendMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  friendName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.ink,
  },
  friendMotto: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 1,
  },
  footNote: {
    marginTop: 22,
    fontSize: 11.5,
    color: colors.muted,
    lineHeight: 18,
    textAlign: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 32, 30, 0.5)',
  },
  backdropFill: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    backgroundColor: colors.bg,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  sheetHandle: {
    width: 42,
    height: 5,
    borderRadius: 999,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: fonts.serif,
    fontSize: 20,
    fontWeight: '900',
    color: colors.ink,
  },
  sheetSub: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 3,
    lineHeight: 18,
  },
  previewWrap: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 7,
    marginTop: 12,
  },
  emojiWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  emojiOpt: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiOptText: {
    fontSize: 23,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  counterText: {
    fontSize: 11,
    color: colors.muted,
    fontFamily: fonts.mono,
  },
  modalActs: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmBox: {
    marginTop: 14,
    padding: 13,
    borderRadius: 16,
    backgroundColor: colors.badSoft,
  },
  confirmText: {
    fontSize: 13,
    lineHeight: 21,
    color: colors.ink2,
    marginBottom: 12,
  },
});
