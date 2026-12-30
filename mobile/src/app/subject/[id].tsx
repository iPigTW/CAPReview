import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ChapterRow } from '@/components/ChapterRow';
import { NotFound } from '@/components/NotFound';
import { Screen } from '@/components/Screen';
import { AppButton, Card, STile, SectionHead, Tag } from '@/components/ui';
import {
  VOLS,
  courseMastery,
  studiedCount,
  subjectMap,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function SubjectScreen() {
  const { colors, dark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state, launchQuiz } = useStore();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) || '';
  const s = subjectMap[id];

  if (!s) return <NotFound message="找不到這個科目" />;

  const st = studiedCount(state, s.chapters);
  const total = s.count;
  const m = courseMastery(state, s);
  const first = s.chapters[0];
  const looseChapters = s.chapters.filter((ch) => !ch.vol);

  const startSubjectQuiz = () => {
    const ok = launchQuiz({
      mode: 'practice',
      vols: [],
      subjectIds: [s.id],
      count: 10,
      label: `${s.name}・本科測驗`,
    });
    if (ok) router.push('/quiz/run');
  };

  return (
    <Screen title={s.name}>
      <View style={[styles.hero, { backgroundColor: dark ? colors.cardAlt : s.tint }]}>
        <Text pointerEvents="none" style={[styles.watermark, { color: s.color }]}>
          {s.icon}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <STile subject={s} size="lg" onTint />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.nm}>{s.name}</Text>
            <Text style={styles.tagline}>{s.tagline}</Text>
            <View style={{ marginTop: 8, flexDirection: 'row' }}>
              <Tag label={s.domainLabel} bg={colors.card} color={s.color} />
            </View>
          </View>
        </View>
        <Text style={styles.desc}>{s.description}</Text>
        <View style={styles.hs}>
          <View>
            <Text style={styles.hsN}>{total}</Text>
            <Text style={styles.hsL}>章節數</Text>
          </View>
          <View>
            <Text style={styles.hsN}>{st}</Text>
            <Text style={styles.hsL}>已複習</Text>
          </View>
          <View>
            <Text style={styles.hsN}>{m}%</Text>
            <Text style={styles.hsL}>精熟度</Text>
          </View>
        </View>
        <View style={styles.actions}>
          <AppButton
            variant="accent"
            icon="clipboard-outline"
            onPress={startSubjectQuiz}
            style={{ flex: 1 }}
            testID="start-subject-quiz"
          >
            測驗本科
          </AppButton>
          {first ? (
            <AppButton variant="ghost" onPress={() => router.push(`/chapter/${first.id}`)}>
              開始複習
            </AppButton>
          ) : null}
        </View>
      </View>

      <View style={{ paddingHorizontal: 18, marginTop: 12 }}>
        <AppButton
          variant="soft"
          icon="add-outline"
          onPress={() => router.push(`/custom-curriculum?subjectId=${encodeURIComponent(s.id)}`)}
          testID="subject-add-chapter"
        >
          新增自訂章節
        </AppButton>
      </View>

      <View style={{ paddingHorizontal: 18 }}>
        {VOLS.map((v) => {
          const chs = s.vols[v.key] || [];
          if (!chs.length) return null;
          return (
            <View key={v.key} style={{ marginTop: 26 }}>
              <SectionHead title={v.label} right={`${chs.length} 章・已複習 ${studiedCount(state, chs)}`} />
              <Card style={{ overflow: 'hidden' }}>
                {chs.map((ch, i) => (
                  <ChapterRow
                    key={ch.id}
                    ch={ch}
                    num={ch.volIdx}
                    last={i === chs.length - 1}
                    onPress={() => router.push(`/chapter/${ch.id}`)}
                  />
                ))}
              </Card>
            </View>
          );
        })}
        {looseChapters.length ? (
          <View style={{ marginTop: 26 }}>
            <SectionHead
              title={s.custom ? '章節' : '未分冊'}
              right={`${looseChapters.length} 章・已複習 ${studiedCount(state, looseChapters)}`}
            />
            <Card style={{ overflow: 'hidden' }}>
              {looseChapters.map((ch, i) => (
                <ChapterRow
                  key={ch.id}
                  ch={ch}
                  num={ch.volIdx}
                  last={i === looseChapters.length - 1}
                  onPress={() => router.push(`/chapter/${ch.id}`)}
                />
              ))}
            </Card>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  hero: {
    position: 'relative',
    marginHorizontal: 18,
    marginTop: 4,
    padding: 20,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.05)',
  },
  watermark: {
    position: 'absolute',
    right: -6,
    bottom: -30,
    fontFamily: fonts.serif,
    fontWeight: '900',
    fontSize: 120,
    lineHeight: 132,
    opacity: 0.1,
  },
  nm: { fontFamily: fonts.serif, fontSize: 24, fontWeight: '900', letterSpacing: 0.5, color: colors.ink },
  tagline: { fontSize: 13, color: colors.ink2, marginTop: 4, lineHeight: 20 },
  desc: { fontSize: 12.5, color: colors.ink2, marginTop: 10, lineHeight: 21 },
  hs: { flexDirection: 'row', gap: 16, marginTop: 14 },
  hsN: { fontFamily: fonts.serif, fontSize: 21, fontWeight: '900', lineHeight: 25, color: colors.ink },
  hsL: { fontSize: 11, color: colors.muted, marginTop: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
});
