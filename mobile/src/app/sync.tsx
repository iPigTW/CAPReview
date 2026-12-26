import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { describeSyncStatus } from '@/components/SyncStatus';
import { AppButton, Card, Icon, SectionHead, Tag, type IconName } from '@/components/ui';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

function Bullet({ children }: { children: React.ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.li}>
      <Text style={styles.bullet}>•</Text>
      <Text style={styles.liText}>{children}</Text>
    </View>
  );
}

function InfoCard({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Card style={styles.card}>
      <View style={styles.cardHead}>
        <Icon name={icon} size={18} color={colors.brand} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {children}
    </Card>
  );
}

export default function SyncScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { sync } = useStore();
  const info = describeSyncStatus(sync);
  const busy = sync.status === 'signing-in' || sync.status === 'syncing';

  return (
    <Screen title="雲端同步">
      <View style={{ paddingHorizontal: 18, paddingTop: 14 }}>
        {/* Account & status card */}
        <Card style={styles.heroCard}>
          <View style={styles.accountRow}>
            {sync.user?.photoURL ? (
              <Image source={{ uri: sync.user.photoURL }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatar}>
                <Icon
                  name={sync.user ? 'person' : 'logo-google'}
                  size={24}
                  color={sync.user ? colors.gold : colors.brand}
                />
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.titleRow}>
                <Text style={styles.accountName} numberOfLines={1}>
                  {sync.user ? sync.user.displayName || 'Google 使用者' : 'Google 帳號同步'}
                </Text>
                <Tag label={info.label} variant={info.variant} />
              </View>
              <Text style={styles.accountSub} numberOfLines={2}>
                {sync.user?.email || info.detail}
              </Text>
            </View>
          </View>

          {sync.user ? <Text style={styles.statusDetail}>{info.detail}</Text> : null}

          {sync.error && sync.status === 'error' ? (
            <View style={styles.errBox}>
              <Icon name="alert-circle-outline" size={16} color={colors.bad} />
              <Text style={styles.errText}>{sync.error}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            {!sync.configured ? (
              <AppButton variant="soft" block disabled testID="sync-unconfigured-btn">
                尚未設定 Firebase 憑證
              </AppButton>
            ) : !sync.user ? (
              <AppButton
                variant="brand"
                block
                icon="logo-google"
                loading={sync.status === 'signing-in'}
                disabled={busy}
                onPress={() => void sync.signIn()}
                testID="sync-signin-btn"
              >
                使用 Google 帳號登入
              </AppButton>
            ) : (
              <>
                <AppButton
                  variant="brand"
                  icon="sync-outline"
                  loading={sync.status === 'syncing'}
                  disabled={busy}
                  onPress={() => void sync.syncNow({ silent: false })}
                  testID="sync-now-btn"
                  style={{ flex: 1 }}
                >
                  立即同步
                </AppButton>
                <AppButton
                  variant="ghost"
                  disabled={busy}
                  onPress={() => void sync.signOut()}
                  testID="sync-signout-btn"
                >
                  登出
                </AppButton>
              </>
            )}
          </View>
        </Card>

        {/* Setup guide when unconfigured */}
        {!sync.configured ? (
          <View style={{ marginTop: 22 }}>
            <SectionHead title="Firebase 設定檢查" />
            <InfoCard icon="construct-outline" title="缺少以下環境變數">
              <Text style={styles.p}>
                將專案中的 <Text style={styles.code}>mobile/.env.example</Text> 複製為{' '}
                <Text style={styles.code}>mobile/.env</Text>，填入 Firebase 專案資訊後重新建置 App，即可啟用
                Google 登入與 Cloud Firestore 同步。
              </Text>
              <View style={styles.missingList}>
                {sync.missingKeys.map((k) => (
                  <View key={k} style={styles.missingRow}>
                    <Icon name="ellipse" size={6} color={colors.accent} />
                    <Text style={styles.missingKey}>{k}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.hint}>
                完整步驟（Firebase Console、Android SHA-1、Firestore 安全性規則）請參考專案根目錄的{' '}
                <Text style={styles.b}>README.md</Text>。
              </Text>
            </InfoCard>
          </View>
        ) : null}

        {/* Rules explanation */}
        <View style={{ marginTop: 22 }}>
          <SectionHead title="同步說明" />
          <InfoCard icon="cloud-done-outline" title="會同步哪些資料？">
            <Bullet>已複習章節、每題作答統計（精熟度）、錯題本、收藏章節。</Bullet>
            <Bullet>測驗紀錄（最近 60 筆）、每日任務、連續學習天數與最後閱讀章節。</Bullet>
            <Bullet>進行中的未完成測驗只保留在當前裝置，避免多裝置互相覆蓋。</Bullet>
          </InfoCard>

          <InfoCard icon="git-merge-outline" title="離線與合併規則">
            <Bullet>預設離線優先：沒登入或沒網路時，所有學習進度都會先保存在本機。</Bullet>
            <Bullet>登入後會在開啟 App、回到前景與進度變更時自動合併並上傳至 Firebase。</Bullet>
            <Bullet>兩台裝置各自學習時採聯集合併，已移除的收藏或答對的錯題不會被舊資料復活。</Bullet>
            <Bullet>按下「重設學習資料」時會同步清空雲端紀錄，避免重新載入舊進度。</Bullet>
          </InfoCard>

          <InfoCard icon="shield-checkmark-outline" title="隱私與資料位置">
            <Text style={styles.p}>
              你的資料只存放在 Firebase 帳號對應的專屬路徑{' '}
              <Text style={styles.code}>users/{'{uid}'}/data/progress</Text>
              ，搭配 Firestore 安全性規則後，只有你自己登入的帳號能讀寫。
            </Text>
          </InfoCard>
        </View>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  heroCard: { padding: 18 },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarImg: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.brandSoft,
    flexShrink: 0,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  accountName: { fontFamily: fonts.serif, fontSize: 17.5, fontWeight: '900', color: colors.ink, flexShrink: 1 },
  accountSub: { fontSize: 12.5, color: colors.muted, marginTop: 3, lineHeight: 18 },
  statusDetail: {
    marginTop: 12,
    fontSize: 12.5,
    color: colors.ink2,
    backgroundColor: colors.cardAlt,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 11,
    lineHeight: 19,
  },
  errBox: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: colors.badSoft,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 11,
  },
  errText: { flex: 1, fontSize: 12.5, color: colors.bad, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 15 },
  card: { paddingVertical: 16, paddingHorizontal: 17, marginBottom: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 9 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  p: { fontSize: 13.5, lineHeight: 23, color: colors.ink2 },
  b: { fontWeight: '700', color: colors.ink },
  code: { fontFamily: fonts.mono, fontSize: 12, color: colors.brand, fontWeight: '700' },
  missingList: {
    marginTop: 10,
    backgroundColor: colors.cardAlt,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 6,
  },
  missingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  missingKey: { fontFamily: fonts.mono, fontSize: 11.5, color: colors.ink2, flexShrink: 1 },
  hint: { marginTop: 10, fontSize: 12.5, color: colors.muted, lineHeight: 20 },
  li: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  bullet: { color: colors.brand, fontWeight: '900', fontSize: 14, lineHeight: 22 },
  liText: { flex: 1, fontSize: 13.5, lineHeight: 22, color: colors.ink2 },
});
