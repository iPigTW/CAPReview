import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { DailyCard } from '@/components/DailyCard';
import { Screen } from '@/components/Screen';
import { describeSyncStatus } from '@/components/SyncStatus';
import {
  AppButton,
  Card,
  Icon,
  PageHead,
  SectionHead,
  Tag,
  cardShadow,
  type IconName,
} from '@/components/ui';
import {
  APP_VERSION,
  MODE_LABEL,
  activeCustomChapters,
  activeCustomQuestions,
  activeCustomSubjects,
  activeStreak,
  chapters,
  fmtDateTime,
  masteredCount,
  overallAnswered,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { friendsBadgeCount } from '@/lib/friends';
import { checkAndFetchUpdate, reloadToApplyUpdate, useUpdatesState } from '@/services/appUpdates';
import { notifyNewFriendNudges } from '@/services/friendsNotifications';
import { getFriendsOverview } from '@/services/friends';
import { getIdToken } from '@/services/googleAuth';
import { loadQuizNotes } from '@/services/quizNotes';
import { getAdminStatus } from '@/services/sharedBanks';
import { useStore } from '@/store/store';

function StatBox({
  value,
  unit,
  label,
  color,
}: {
  value: string | number;
  unit?: string;
  label: string;
  color: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.stat}>
      <Text style={[styles.statN, { color }]}>
        {value}
        {unit ? <Text style={{ fontSize: 12 }}>{unit}</Text> : null}
      </Text>
      <Text style={styles.statL}>{label}</Text>
    </View>
  );
}

function MenuItem({
  icon,
  iconBg,
  iconColor,
  label,
  labelColor,
  badge,
  badgeBg,
  badgeColor,
  last = false,
  onPress,
  testID,
}: {
  icon: IconName;
  iconBg: string;
  iconColor: string;
  label: string;
  labelColor?: string;
  badge?: number;
  badgeBg?: string;
  badgeColor?: string;
  last?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [styles.menuItem, !last && styles.menuBorder, pressed && { backgroundColor: colors.cardAlt }]}
    >
      <View style={[styles.mi, { backgroundColor: iconBg }]}>
        <Icon name={icon} size={18} color={iconColor} />
      </View>
      <Text style={[styles.menuLabel, labelColor ? { color: labelColor } : null]}>{label}</Text>
      {badge ? (
        <View style={[styles.badge, badgeBg ? { backgroundColor: badgeBg } : null]}>
          <Text style={[styles.badgeText, badgeColor ? { color: badgeColor } : null]}>{badge}</Text>
        </View>
      ) : null}
      <Icon name="chevron-forward" size={17} color={colors.chevron} />
    </Pressable>
  );
}

export default function MeScreen() {
  const router = useRouter();
  const { state, openReset, sync, showToast } = useStore();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const updatesState = useUpdatesState();
  const syncInfo = describeSyncStatus(sync);
  const { colors, dark, sound, toggleMode, toggleSound } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [friendsBadge, setFriendsBadge] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [notesCount, setNotesCount] = useState(0);

  // Best-effort badge for unread nudges + incoming friend requests and admin
  // entry visibility (checked by the server from Cloudflare KV); refreshed
  // whenever "我的" gains focus.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Local quiz notes are available even when signed out.
      void loadQuizNotes().then((notes) => {
        if (!cancelled) setNotesCount(notes.length);
      });
      if (!sync.configured || !sync.user) {
        setFriendsBadge(0);
        setIsAdmin(false);
        return () => {
          cancelled = true;
        };
      }
      void (async () => {
        try {
          const token = await getIdToken();
          if (!token) {
            if (!cancelled) {
              setFriendsBadge(0);
              setIsAdmin(false);
            }
            return;
          }
          void getAdminStatus(token)
            .then((ok) => {
              if (!cancelled) setIsAdmin(ok);
            })
            .catch(() => {
              if (!cancelled) setIsAdmin(false);
            });
          const data = await getFriendsOverview(token);
          if (!cancelled) {
            setFriendsBadge(friendsBadgeCount(data));
            void notifyNewFriendNudges(data);
          }
        } catch {
          // Badge/admin check is best-effort; /friends shows detailed errors and retry.
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [sync.configured, sync.user]),
  );

  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    // Automatic ON_LOAD startup check may already have downloaded an update;
    // calling checkForUpdateAsync() again in that state only produces a
    // wrapped native rejection, so offer the restart directly instead.
    if (updatesState.isUpdatePending) {
      Alert.alert('發現新版本', '更新內容已下載完成，要立即重新啟動套用嗎？', [
        { text: '稍後', style: 'cancel' },
        { text: '立即重啟', onPress: () => void reloadToApplyUpdate() },
      ]);
      return;
    }
    if (updatesState.isChecking || updatesState.isDownloading || updatesState.isStartupProcedureRunning) {
      showToast('更新正在背景檢查或下載中，請稍後重新啟動 App');
      return;
    }
    setCheckingUpdate(true);
    try {
      const res = await checkAndFetchUpdate();
      if (res.status === 'downloaded') {
        Alert.alert('發現新版本', '更新內容已下載完成，要立即重新啟動套用嗎？', [
          { text: '稍後', style: 'cancel' },
          { text: '立即重啟', onPress: () => void reloadToApplyUpdate() },
        ]);
      } else {
        showToast(res.message);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };
  const studied = Object.keys(state.studied).length;
  const masteredTotal = masteredCount(state, chapters);
  const answered = overallAnswered(state);
  const acc = answered.total ? Math.round((answered.right / answered.total) * 100) : 0;
  const streak = activeStreak(state);
  const best = state.streak.best || 0;
  const history = state.history;
  const wc = Object.keys(state.wrong).length;
  const bc = Object.keys(state.bookmarks).length;
  const qc = activeCustomQuestions(state.customQuestions).length;
  const customCurriculumCount =
    activeCustomSubjects(state.customSubjects).length + activeCustomChapters(state.customChapters).length;

  return (
    <Screen>
      <PageHead title="我的學習" subtitle="本機離線保存，可選用 Google 帳號雲端同步。" />

      <View style={{ paddingHorizontal: 18 }}>
        {/* Profile hero */}
        <LinearGradient
          colors={dark ? ['#1B2D2B', '#223A37'] : ['#FFF7E8', '#FBEBCB']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          {sync.user?.photoURL ? (
            <Image source={{ uri: sync.user.photoURL }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {sync.user?.displayName ? sync.user.displayName.slice(0, 1) : '學'}
              </Text>
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroNm} numberOfLines={1}>
              {sync.user ? sync.user.displayName || sync.user.email || 'Google 使用者' : '國中會考生'}
            </Text>
            <Text style={styles.heroSub}>
              連續學習 {streak} 天・最佳 {best} 天・已複習 {studied} / {chapters.length} 章
            </Text>
          </View>
        </LinearGradient>

        {/* Stats */}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <StatBox value={acc} unit="%" label="累計答對率" color={colors.brand} />
          <StatBox value={history.length} label="測驗回數" color={colors.goldInk} />
          <StatBox value={masteredTotal} label="精熟章節" color={colors.accentDeep} />
        </View>

        {/* Today's tasks with details */}
        <DailyCard variant="me" style={{ marginTop: 16 }} />

        {/* Cloud sync */}
        <View style={{ marginTop: 26 }}>
          <SectionHead title="雲端同步" right={sync.user ? sync.user.email || 'Google 帳號' : '選用功能'} />
          <Card style={styles.syncCard}>
            <Pressable
              onPress={() => router.push('/sync')}
              accessibilityRole="button"
              testID="menu-sync"
              style={({ pressed }) => [styles.syncHead, pressed && { opacity: 0.78 }]}
            >
              <View style={[styles.mi, { backgroundColor: colors.brandSoft }]}>
                <Icon name="logo-google" size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <Text style={styles.menuLabelFlex}>Google 帳號同步</Text>
                  <Tag label={syncInfo.label} variant={syncInfo.variant} />
                </View>
                <Text style={styles.syncSub} numberOfLines={2}>
                  {syncInfo.detail}
                </Text>
              </View>
              <Icon name="chevron-forward" size={17} color={colors.chevron} />
            </Pressable>

            <View style={styles.syncActs}>
              {!sync.configured ? (
                <AppButton
                  variant="soft"
                  size="sm"
                  icon="settings-outline"
                  onPress={() => router.push('/sync')}
                  testID="me-sync-setup"
                  style={{ flex: 1 }}
                >
                  查看設定說明
                </AppButton>
              ) : !sync.user ? (
                <AppButton
                  variant="brand"
                  size="sm"
                  icon="logo-google"
                  loading={sync.status === 'signing-in'}
                  onPress={() => void sync.signIn()}
                  testID="me-sync-signin"
                  style={{ flex: 1 }}
                >
                  使用 Google 帳號登入
                </AppButton>
              ) : (
                <>
                  <AppButton
                    variant="brand"
                    size="sm"
                    icon="sync-outline"
                    loading={sync.status === 'syncing'}
                    onPress={() => void sync.syncNow({ silent: false })}
                    testID="me-sync-now"
                    style={{ flex: 1 }}
                  >
                    立即同步
                  </AppButton>
                  <AppButton
                    variant="ghost"
                    size="sm"
                    onPress={() => router.push('/sync')}
                    testID="me-sync-manage"
                  >
                    管理
                  </AppButton>
                </>
              )}
            </View>
          </Card>
        </View>

        {/* Friends */}
        <View style={{ marginTop: 26 }}>
          <SectionHead title="好友" />
          <Card style={{ overflow: 'hidden' }}>
            <MenuItem
              icon="people-outline"
              iconBg={colors.accentSoft}
              iconColor={colors.accentDeep}
              label="好友與名片"
              badge={friendsBadge || undefined}
              badgeBg={colors.accentSoft}
              badgeColor={colors.accentDeep}
              last
              onPress={() => router.push('/friends')}
              testID="menu-friends"
            />
          </Card>
        </View>

        {isAdmin ? (
          <View style={{ marginTop: 26 }}>
            <SectionHead title="管理員" right="專屬後台" />
            <Card style={{ overflow: 'hidden' }}>
              <MenuItem
                icon="shield-checkmark-outline"
                iconBg={colors.brandSoft}
                iconColor={colors.brand}
                label="共享題庫管理後台"
                last
                onPress={() => router.push('/admin')}
                testID="menu-admin"
              />
            </Card>
          </View>
        ) : null}

        {/* Recent quizzes */}
        <View style={{ marginTop: 26 }}>
          <SectionHead title="最近測驗" right={`${history.length} 筆紀錄`} />
          {history.length === 0 ? (
            <Card style={{ padding: 18, alignItems: 'center' }}>
              <Text style={styles.smallMuted}>還沒有測驗紀錄，去完成第一回測驗吧。</Text>
              <AppButton
                variant="accent"
                size="sm"
                onPress={() => router.push('/quiz')}
                style={{ marginTop: 12 }}
              >
                開始測驗
              </AppButton>
            </Card>
          ) : (
            <Card style={{ overflow: 'hidden' }}>
              {history.slice(0, 6).map((r, i, arr) => {
                const p = r.total ? Math.round((r.correct / r.total) * 100) : 0;
                const tone =
                  p >= 80
                    ? { bg: colors.okSoft, fg: colors.ok }
                    : p >= 60
                      ? { bg: colors.goldSoft, fg: colors.goldInk }
                      : { bg: colors.badSoft, fg: colors.bad };
                return (
                  <Pressable
                    key={r.id}
                    onPress={() => router.push(`/result/${r.id}`)}
                    accessibilityRole="button"
                    testID={`history-${r.id}`}
                    style={({ pressed }) => [
                      styles.recRow,
                      i < arr.length - 1 && styles.menuBorder,
                      pressed && { backgroundColor: colors.cardAlt },
                    ]}
                  >
                    <View style={[styles.score, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.scoreText, { color: tone.fg }]}>{p}%</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.recT}>{r.scopeLabel}</Text>
                      <Text style={styles.recS}>
                        {MODE_LABEL[r.mode]}・答對 {r.correct}/{r.total}・{fmtDateTime(r.ts)}
                      </Text>
                    </View>
                    <Icon name="chevron-forward" size={17} color={colors.chevron} />
                  </Pressable>
                );
              })}
            </Card>
          )}
        </View>

        {/* Tools */}
        <View style={{ marginTop: 26 }}>
          <SectionHead title="學習工具" />
          <Card style={{ overflow: 'hidden' }}>
            <MenuItem
              icon="calendar-outline"
              iconBg={colors.brandSoft}
              iconColor={colors.brand}
              label="自訂讀書計畫"
              onPress={() => router.push('/plan')}
              testID="menu-plan"
            />
            <MenuItem
              icon="sparkles-outline"
              iconBg={colors.goldSoft}
              iconColor={colors.goldInk}
              label="我的題庫與 AI 出題"
              badge={qc || undefined}
              badgeBg={colors.goldSoft}
              badgeColor={colors.goldInk}
              onPress={() => router.push('/mybank')}
              testID="menu-mybank"
            />
            <MenuItem
              icon="hardware-chip-outline"
              iconBg={colors.brandSoft}
              iconColor={colors.brand}
              label="AI 設定（模型與金鑰）"
              onPress={() => router.push('/ai-settings')}
              testID="menu-ai-settings"
            />
            <MenuItem
              icon="library-outline"
              iconBg={colors.accentSoft}
              iconColor={colors.accentDeep}
              label="自訂科目與章節"
              badge={customCurriculumCount || undefined}
              badgeBg={colors.accentSoft}
              badgeColor={colors.accentDeep}
              onPress={() => router.push('/custom-curriculum')}
              testID="menu-custom-curriculum"
            />
            <MenuItem
              icon="refresh-outline"
              iconBg={colors.accentSoft}
              iconColor={colors.accentDeep}
              label="錯題本"
              badge={wc || undefined}
              onPress={() => router.push('/wrongbook')}
              testID="menu-wrongbook"
            />
            <MenuItem
              icon="document-text-outline"
              iconBg={colors.brandSoft}
              iconColor={colors.brand}
              label="測驗筆記"
              badge={notesCount || undefined}
              onPress={() => router.push('/notes')}
              testID="menu-notes"
            />
            <MenuItem
              icon="bookmark-outline"
              iconBg={colors.goldSoft}
              iconColor={colors.goldInk}
              label="收藏章節"
              badge={bc || undefined}
              badgeBg={colors.goldSoft}
              badgeColor={colors.goldInk}
              onPress={() => router.push('/bookmarks')}
              testID="menu-bookmarks"
            />
            <MenuItem
              icon="search-outline"
              iconBg={colors.brandSoft}
              iconColor={colors.brand}
              label="搜尋重點"
              onPress={() => router.push('/search')}
              testID="menu-search"
            />
            <MenuItem
              icon="happy-outline"
              iconBg={colors.accentSoft}
              iconColor={colors.accentDeep}
              label="我的吉祥物"
              onPress={() => router.push('/mascot')}
              testID="menu-mascot"
            />
            <MenuItem
              icon="information-circle-outline"
              iconBg={colors.brandSoft}
              iconColor={colors.brand3}
              label="課綱說明與資料範圍"
              onPress={() => router.push('/about')}
              testID="menu-about"
            />
            <MenuItem
              icon="cloud-download-outline"
              iconBg={colors.brandSoft}
              iconColor={colors.brand}
              label={
                updatesState.isUpdatePending
                  ? '新版本已下載・點擊重新啟動'
                  : checkingUpdate || updatesState.isChecking || updatesState.isDownloading
                    ? '檢查更新中…'
                    : '檢查應用程式更新'
              }
              last
              onPress={() => void handleCheckUpdate()}
              testID="menu-check-update"
            />
          </Card>
        </View>

        {/* Appearance & sound */}
        <View style={{ marginTop: 26 }}>
          <SectionHead title="外觀與音效" />
          <Card style={{ overflow: 'hidden' }}>
            <Pressable
              onPress={toggleMode}
              accessibilityRole="switch"
              accessibilityLabel="深色模式"
              accessibilityState={{ checked: dark }}
              testID="toggle-dark-mode"
              style={({ pressed }) => [styles.settingRow, styles.menuBorder, pressed && { backgroundColor: colors.cardAlt }]}
            >
              <View style={[styles.mi, { backgroundColor: colors.brandSoft }]}>
                <Icon name={dark ? 'moon' : 'sunny-outline'} size={18} color={colors.brand} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.menuLabel}>深色模式</Text>
                <Text style={styles.settingHint}>{dark ? '目前使用深色主題，點一下切回淺色' : '目前使用淺色主題，點一下切換深色'}</Text>
              </View>
              <View style={[styles.switchTrack, { backgroundColor: dark ? colors.brand : colors.track }]}>
                <View style={[styles.switchThumb, dark && styles.switchThumbOn]} />
              </View>
            </Pressable>
            <Pressable
              onPress={toggleSound}
              accessibilityRole="switch"
              accessibilityLabel="答題音效"
              accessibilityState={{ checked: sound }}
              testID="toggle-answer-sound"
              style={({ pressed }) => [styles.settingRow, pressed && { backgroundColor: colors.cardAlt }]}
            >
              <View style={[styles.mi, { backgroundColor: colors.goldSoft }]}>
                <Icon name={sound ? 'volume-high' : 'volume-mute'} size={18} color={colors.goldInk} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.menuLabel}>答題音效</Text>
                <Text style={styles.settingHint}>{sound ? '答對、答錯時播放提示音，不中斷背景音樂' : '已關閉答題提示音'}</Text>
              </View>
              <View style={[styles.switchTrack, { backgroundColor: sound ? colors.brand : colors.track }]}>
                <View style={[styles.switchThumb, sound && styles.switchThumbOn]} />
              </View>
            </Pressable>
          </Card>
        </View>

        {/* Reset */}
        <View style={{ marginTop: 26 }}>
          <Card style={{ overflow: 'hidden' }}>
            <MenuItem
              icon="trash-outline"
              iconBg={colors.badSoft}
              iconColor={colors.bad}
              label="重設學習資料"
              labelColor={colors.bad}
              last
              onPress={openReset}
              testID="reset-data"
            />
          </Card>
        </View>

        <Text style={styles.footer}>CAPReview v{APP_VERSION}・題庫首次下載後可離線使用</Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  hero: {
    marginTop: 16,
    padding: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarImg: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: colors.brandSoft,
    flexShrink: 0,
  },
  avatarText: { fontFamily: fonts.serif, fontSize: 26, fontWeight: '900', color: colors.gold },
  syncCard: { overflow: 'hidden', paddingBottom: 13 },
  syncHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingBottom: 11,
    paddingHorizontal: 16,
  },
  menuLabelFlex: { fontSize: 14.5, fontWeight: '700', color: colors.ink },
  syncSub: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 17 },
  syncActs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  heroNm: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink },
  heroSub: { fontSize: 12.5, color: colors.goldInk, marginTop: 2, lineHeight: 19 },
  stat: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    alignItems: 'center',
    ...cardShadow,
  },
  statN: { fontFamily: fonts.serif, fontSize: 23, fontWeight: '900', lineHeight: 28 },
  statL: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  smallMuted: { fontSize: 12.5, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  mi: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  menuLabel: { flex: 1, fontSize: 14.5, fontWeight: '600', color: colors.ink },
  badge: {
    minWidth: 22,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
  },
  badgeText: { fontSize: 11.5, fontWeight: '800', color: colors.accentDeep, textAlign: 'center' },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 15 },
  score: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  scoreText: { fontFamily: fonts.serif, fontWeight: '900', fontSize: 15 },
  recT: { fontSize: 14, fontWeight: '700', lineHeight: 19.6, color: colors.ink },
  recS: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  settingHint: { fontSize: 11.5, color: colors.muted, marginTop: 2, lineHeight: 17 },
  switchTrack: {
    width: 46,
    height: 28,
    borderRadius: 999,
    padding: 3,
    justifyContent: 'center',
    flexShrink: 0,
  },
  switchThumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    ...cardShadow,
  },
  switchThumbOn: { transform: [{ translateX: 18 }] },
  footer: { marginTop: 20, marginBottom: 4, textAlign: 'center', fontSize: 12.5, color: colors.muted },
});
