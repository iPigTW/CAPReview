import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ChapterRow } from '@/components/ChapterRow';
import { NotFound } from '@/components/NotFound';
import { Screen } from '@/components/Screen';
import { AppButton, Card, Chip, EmptyState, STile } from '@/components/ui';
import {
  VOLS,
  VOL_LABEL,
  masteredCount,
  studiedCount,
  subjects,
  volChapters,
  type Chapter,
  type VolKey,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function VolumeScreen() {
  const { dark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state, launchQuiz } = useStore();
  const params = useLocalSearchParams<{ vol?: string | string[] }>();
  const vol = (Array.isArray(params.vol) ? params.vol[0] : params.vol) || '';

  if (!VOL_LABEL[vol]) return <NotFound message="找不到這個冊別" />;

  const key = vol as VolKey;
  const label = VOL_LABEL[key];
  const list = volChapters[key];
  const bySubject: { subject: (typeof subjects)[number]; chapters: Chapter[] }[] = [];
  for (const s of subjects) {
    const chs = s.vols[key] || [];
    if (chs.length) bySubject.push({ subject: s, chapters: chs });
  }

  const startVolumeQuiz = () => {
    const ok = launchQuiz({
      mode: 'practice',
      vols: [key],
      subjectIds: [],
      count: 10,
      label: `${label}・全科目`,
    });
    if (ok) router.push('/quiz/run');
  };

  return (
    <Screen title={`${label}複習`}>
      {/* Volume switcher */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: 6 }}
        contentContainerStyle={styles.chipScroll}
      >
        {VOLS.map((v) => (
          <Chip
            key={v.key}
            label={v.label}
            active={v.key === key}
            onPress={() => {
              if (v.key !== key) router.push(`/volume/${v.key}`);
            }}
            testID={`vol-chip-${v.key}`}
          />
        ))}
      </ScrollView>

      {/* Hero */}
      <LinearGradient
        colors={dark ? ['#1B2D2B', '#223A37'] : ['#FFF8EA', '#FDF1D8']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.volHero}
      >
        <Text style={styles.volHeroH2}>{label} 共同複習</Text>
        <Text style={styles.volHeroP}>
          共 {list.length} 章・已複習 {studiedCount(state, list)} 章・精熟 {masteredCount(state, list)} 章
        </Text>
      </LinearGradient>

      {bySubject.length === 0 ? (
        <EmptyState icon="layers-outline" title="這個冊別沒有內容" description="請切換其他冊別。" />
      ) : (
        <View style={{ paddingHorizontal: 18 }}>
          {bySubject.map((item) => (
            <View key={item.subject.id} style={{ marginTop: 14 }}>
              <View style={styles.subjHead}>
                <STile subject={item.subject} size="sm" />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.subjHeadNm}>{item.subject.name}</Text>
                  <Text style={styles.subjHeadCt}>
                    {item.chapters.length} 章・已複習 {studiedCount(state, item.chapters)} / {item.chapters.length}
                  </Text>
                </View>
                <AppButton
                  variant="soft"
                  size="sm"
                  onPress={() => router.push(`/subject/${item.subject.id}`)}
                >
                  看科目
                </AppButton>
              </View>
              <Card style={{ overflow: 'hidden' }}>
                {item.chapters.map((ch, i) => (
                  <ChapterRow
                    key={ch.id}
                    ch={ch}
                    num={ch.volIdx}
                    last={i === item.chapters.length - 1}
                    onPress={() => router.push(`/chapter/${ch.id}`)}
                  />
                ))}
              </Card>
            </View>
          ))}

          <View style={{ marginTop: 26 }}>
            <AppButton
              variant="accent"
              size="lg"
              block
              icon="clipboard-outline"
              onPress={startVolumeQuiz}
              testID="start-volume-quiz"
            >
              測驗{label}全部科目（10 題）
            </AppButton>
            <Text style={styles.quizNote}>
              隨機抽取{label}各科題目，練習模式即時看解析
            </Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  chipScroll: { paddingHorizontal: 18, paddingTop: 2, paddingBottom: 6, gap: 8 },
  volHero: {
    marginHorizontal: 18,
    marginTop: 4,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
  },
  volHeroH2: { fontFamily: fonts.serif, fontSize: 22, fontWeight: '900', color: colors.ink },
  volHeroP: { marginTop: 4, fontSize: 12.5, color: colors.goldInk },
  subjHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4, paddingBottom: 8, paddingHorizontal: 4 },
  subjHeadNm: { fontWeight: '800', fontSize: 15, color: colors.ink },
  subjHeadCt: { fontSize: 12, color: colors.muted, marginTop: 1 },
  quizNote: { marginTop: 8, textAlign: 'center', fontSize: 12.5, color: colors.muted },
});
