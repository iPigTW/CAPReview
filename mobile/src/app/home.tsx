import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DailyCard } from '@/components/DailyCard';
import { Screen } from '@/components/Screen';
import { TodayPlanCard } from '@/components/TodayPlanCard';
import {
  Icon,
  IconButton,
  STile,
  SectionHead,
  shadowStyle,
  type IconName,
} from '@/components/ui';
import {
  SHORT_NAME,
  VOLS,
  VOL_LABEL,
  activeStreak,
  chapters,
  examInfo,
  greetingFor,
  masteredCount,
  subjectMap,
  subjects,
  volChapters,
  type Subject,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

function HeroPill({ icon, label }: { icon: IconName; label: string }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.pill}>
      <Icon name={icon} size={14} color={colors.gold} />
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

function VolTile({
  label,
  count,
  doneV,
  alt,
  onPress,
}: {
  label: string;
  count: number;
  doneV: number;
  alt: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}複習`}
      style={({ pressed }) => [styles.volTile, pressed && { transform: [{ scale: 0.97 }] }]}
    >
      <View style={[styles.volBadge, alt && { backgroundColor: colors.goldSoft }]}>
        <Text style={[styles.volBadgeText, alt && { color: colors.goldInk }]}>{label}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.volT}>{label}</Text>
        <Text style={styles.volS}>
          {count} 章・已複習 {doneV}
        </Text>
      </View>
    </Pressable>
  );
}

function SubjMini({ subject, onPress }: { subject: Subject; onPress: () => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subject.name}
      style={({ pressed }) => [styles.subjMini, pressed && { transform: [{ scale: 0.95 }] }]}
    >
      <STile subject={subject} />
      <Text style={styles.subjMiniNm} numberOfLines={1}>
        {SHORT_NAME[subject.id] || subject.name}
      </Text>
      <Text style={styles.subjMiniCt}>{subject.count} 章</Text>
    </Pressable>
  );
}

function StatTile({
  n,
  label,
  tone = 'brand',
  onPress,
}: {
  n: string | number;
  label: string;
  tone?: 'brand' | 'gold' | 'accent';
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const color = tone === 'gold' ? colors.goldInk : tone === 'accent' ? colors.accentDeep : colors.brand;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.stat, pressed && { transform: [{ scale: 0.97 }] }]}
    >
      <Text style={[styles.statN, { color }]}>{n}</Text>
      <Text style={styles.statL}>{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state } = useStore();
  const now = new Date();
  const greet = greetingFor(now);
  const wk = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
  const exam = examInfo(now);
  const streak = activeStreak(state, now);
  const studiedTotal = Object.keys(state.studied).length;
  const masteredTotal = masteredCount(state, chapters);
  const wc = Object.keys(state.wrong).length;

  let cont = state.lastChapter ? chapters.find((c) => c.id === state.lastChapter) : undefined;
  if (!cont) cont = chapters[0];
  const contSubject = cont ? subjectMap[cont.subjectId] : undefined;

  return (
    <Screen contentStyle={{ paddingBottom: 28 }}>
      {/* Brand row */}
      <View style={styles.homeTop}>
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>復</Text>
          </View>
          <View>
            <Text style={styles.brandName}>CAPReview</Text>
            <Text style={styles.brandSub}>108 課綱・國中複習</Text>
          </View>
        </View>
        <IconButton
          name="search-outline"
          accessibilityLabel="搜尋"
          onPress={() => router.push('/search')}
        />
      </View>

      {/* Greeting */}
      <View style={styles.hello}>
        <Text style={styles.helloH1}>{greet}，同學</Text>
        <Text style={styles.helloP}>
          {now.getMonth() + 1} 月 {now.getDate()} 日・星期{wk}・距離會考還有一點時間，慢慢累積就會看見進步。
        </Text>
      </View>

      {/* Exam countdown hero */}
      <LinearGradient
        colors={['#133F3C', '#1B5A55', '#2A8177']}
        start={{ x: 0.05, y: 0.05 }}
        end={{ x: 0.95, y: 0.95 }}
        style={styles.hero}
      >
        <View style={styles.heroGlowGold} pointerEvents="none" />
        <View style={styles.heroGlowOrange} pointerEvents="none" />
        <View style={styles.kickerRow}>
          <Icon name="locate-outline" size={16} color="#F6D98A" />
          <Text style={styles.kicker}>國中教育會考倒數</Text>
        </View>
        <View style={styles.heroGrid}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroTitle}>
              {exam.days === 0 ? '今天就是會考日' : '今天也前進一點點'}
            </Text>
            <Text style={styles.heroNote}>
              {exam.days === 0 ? '深呼吸，把會的都穩穩寫出來。' : '每天一章或一回測驗，把 108 課綱重點走完一遍。'}
            </Text>
          </View>
          <View style={styles.heroCount}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
              <Text style={styles.heroNum}>{exam.days}</Text>
              <Text style={styles.heroUnit}>天</Text>
            </View>
            <Text style={styles.heroCap}>{exam.text}</Text>
          </View>
        </View>
        <View style={styles.heroFoot}>
          <HeroPill icon="flame-outline" label={`連續學習 ${streak} 天`} />
          <HeroPill icon="book-outline" label={`已複習 ${studiedTotal} / ${chapters.length} 章`} />
        </View>
      </LinearGradient>

      {/* Search shortcut */}
      <Pressable
        onPress={() => router.push('/search')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.searchLink, pressed && { opacity: 0.9 }]}
      >
        <Icon name="search-outline" size={18} color={colors.brand} />
        <Text style={styles.searchLinkText}>搜尋章節、重點或關鍵字，例如「絕對值」</Text>
      </Pressable>

      {/* Today's custom study plan */}
      <TodayPlanCard style={{ marginHorizontal: 18, marginTop: 16 }} />

      {/* Daily tasks */}
      <DailyCard style={{ marginHorizontal: 18, marginTop: 16 }} />

      {/* By volume */}
      <View style={styles.wrapSection}>
        <SectionHead title="依冊別複習" right="所有科目 →" rightOnPress={() => router.push('/subjects')} />
        <View style={{ gap: 10 }}>
          {[VOLS.slice(0, 2), VOLS.slice(2, 4), VOLS.slice(4, 6)].map((pair, rowIdx) => (
            <View key={rowIdx} style={{ flexDirection: 'row', gap: 10 }}>
              {pair.map((v) => {
                const list = volChapters[v.key];
                const doneV = list.filter((ch) => !!state.studied[ch.id]).length;
                return (
                  <View key={v.key} style={{ flex: 1 }}>
                    <VolTile
                      label={v.label}
                      count={list.length}
                      doneV={doneV}
                      alt={v.key === '7-2' || v.key === '8-2' || v.key === '9-2'}
                      onPress={() => router.push(`/volume/${v.key}`)}
                    />
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      {/* Continue */}
      {cont && contSubject ? (
        <View style={styles.wrapSection}>
          <SectionHead title={state.lastChapter ? '繼續複習' : '從這裡開始'} />
          <Pressable
            onPress={() => router.push(`/chapter/${cont!.id}`)}
            accessibilityRole="button"
            style={({ pressed }) => pressed && { transform: [{ scale: 0.985 }] }}
          >
            <View style={styles.continueCard}>
              <STile subject={contSubject} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.contMeta, { color: contSubject.color }]}>
                  {contSubject.name}
                  {cont.vol ? `・${VOL_LABEL[cont.vol]}` : ''}
                </Text>
                <Text style={styles.contTitle}>{cont.title}</Text>
              </View>
              <Icon name="chevron-forward" size={18} color={colors.muted} />
            </View>
          </Pressable>
        </View>
      ) : null}

      {/* Subject overview */}
      <View style={styles.wrapSection}>
        <SectionHead
          title="科目總覽"
          right={`全部 ${subjects.length} 科 →`}
          rightOnPress={() => router.push('/subjects')}
        />
        <View style={styles.subjGrid}>
          {subjects.map((s) => (
            <SubjMini key={s.id} subject={s} onPress={() => router.push(`/subject/${s.id}`)} />
          ))}
        </View>
      </View>

      {/* My totals */}
      <View style={[styles.wrapSection, { marginTop: 26 }]}>
        <SectionHead title="我的累積" right="學習總覽 →" rightOnPress={() => router.push('/me')} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <StatTile n={studiedTotal} label="已複習章節" onPress={() => router.push('/subjects')} />
          <StatTile n={masteredTotal} label="精熟章節" tone="gold" onPress={() => router.push('/quiz')} />
          <StatTile n={wc} label="待訂正錯題" tone="accent" onPress={() => router.push('/wrongbook')} />
        </View>
      </View>

      <Text style={styles.footer}>離線可用・資料只存在這台裝置</Text>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  homeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowStyle('0 6px 14px rgba(22, 78, 74, 0.28)', '#164E4A', 0.28, 7, 6, 3),
  },
  brandMarkText: { fontFamily: fonts.serif, fontWeight: '900', fontSize: 20, color: colors.gold },
  brandName: { fontFamily: fonts.serif, fontWeight: '800', fontSize: 17, letterSpacing: 0.3, color: colors.ink, lineHeight: 21 },
  brandSub: { fontSize: 11, color: colors.muted, letterSpacing: 0.4 },
  hello: { paddingHorizontal: 18, paddingTop: 18 },
  helloH1: {
    fontFamily: fonts.serif,
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 0.5,
    lineHeight: 34,
    color: colors.ink,
  },
  helloP: { marginTop: 4, fontSize: 13, color: colors.muted, lineHeight: 21 },
  hero: {
    position: 'relative',
    marginHorizontal: 18,
    marginTop: 16,
    paddingTop: 22,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderRadius: 26,
    overflow: 'hidden',
    ...shadowStyle('0 16px 34px rgba(19, 63, 60, 0.28)', '#133F3C', 0.28, 17, 16, 8),
  },
  heroGlowGold: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    right: -62,
    top: -78,
    backgroundColor: 'rgba(242, 193, 78, 0.16)',
  },
  heroGlowOrange: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    left: -58,
    bottom: -82,
    backgroundColor: 'rgba(242, 107, 58, 0.16)',
  },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontSize: 12, letterSpacing: 1.4, color: '#F6D98A', fontWeight: '700' },
  heroGrid: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginTop: 12 },
  heroTitle: {
    fontFamily: fonts.serif,
    fontSize: 23,
    fontWeight: '900',
    lineHeight: 31,
    letterSpacing: 0.5,
    color: '#fff',
  },
  heroNote: { marginTop: 6, fontSize: 12.5, color: 'rgba(255,255,255,0.72)', lineHeight: 19 },
  heroCount: { alignItems: 'flex-end', flexShrink: 0 },
  heroNum: {
    fontFamily: fonts.serif,
    fontSize: 46,
    fontWeight: '900',
    lineHeight: 48,
    color: colors.gold,
    letterSpacing: -1,
  },
  heroUnit: { fontSize: 12, marginLeft: 2, marginBottom: 6, color: 'rgba(255,255,255,0.85)' },
  heroCap: { fontSize: 11.5, color: 'rgba(255,255,255,0.65)', marginTop: 4 },
  heroFoot: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  pillText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.92)' },
  searchLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 18,
    marginTop: 16,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2),
  },
  searchLinkText: { flex: 1, fontSize: 14, color: colors.muted },
  wrapSection: { paddingHorizontal: 18, marginTop: 26 },
  volTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    ...shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2),
  },
  volBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  volBadgeText: { fontFamily: fonts.serif, fontWeight: '900', fontSize: 14, color: colors.brand },
  volT: { fontWeight: '800', fontSize: 15, lineHeight: 20, color: colors.ink },
  volS: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  subjGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  subjMini: {
    width: '23.5%',
    alignItems: 'center',
    gap: 6,
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 4,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    ...shadowStyle('0 4px 12px rgba(22, 78, 74, 0.04)', '#164E4A', 0.04, 6, 4, 1),
  },
  subjMiniNm: { fontSize: 12, fontWeight: '700', color: colors.ink2, lineHeight: 15, textAlign: 'center' },
  subjMiniCt: { fontSize: 10.5, color: colors.muted },
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    ...shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2),
  },
  contMeta: { fontSize: 12.5, fontWeight: '700' },
  contTitle: { fontSize: 14.5, fontWeight: '700', lineHeight: 21, color: colors.ink, marginTop: 1 },
  stat: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    alignItems: 'center',
    ...shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2),
  },
  statN: { fontFamily: fonts.serif, fontSize: 23, fontWeight: '900', lineHeight: 28 },
  statL: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  footer: { marginTop: 26, marginBottom: 4, textAlign: 'center', fontSize: 12.5, color: colors.muted },
});
