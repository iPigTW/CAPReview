import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Card, Chip, EmptyState, Icon, PageHead } from '@/components/ui';
import { chapterMap } from '@/lib/core';
import { EXAM_SUBJECTS, EXAM_YEARS, examByChapter, examPaper, examQuestions, type ExamSubject } from '@/lib/exams';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, serif, type ThemeColors } from '@/lib/theme';

const SUBJECT_ORDER: ExamSubject[] = ['chinese', 'english', 'math', 'social', 'natural'];
const SUBJECT_HINT: Record<ExamSubject, string> = {
  chinese: '閱讀理解・文言文・字詞成語',
  english: '單題・克漏字・閱讀測驗',
  math: '選擇題・幾何與計算',
  social: '歷史・地理・公民',
  natural: '生物・理化・地球科學',
};
const SUBJECT_TILE: Record<ExamSubject, { icon: string; color: string; tint: string }> = {
  chinese: { icon: '國', color: '#C8553D', tint: '#FBE9E3' },
  english: { icon: '英', color: '#3E6FA8', tint: '#E7EEF8' },
  math: { icon: '數', color: '#2F7D64', tint: '#E3F1EC' },
  social: { icon: '社', color: '#A2653E', tint: '#F5E9DF' },
  natural: { icon: '自', color: '#6A5DA8', tint: '#ECE9F7' },
};

export default function ExamsScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const [year, setYear] = useState<number>(EXAM_YEARS[0] ?? 115);
  const coveredChapters = useMemo(() => Object.keys(examByChapter).filter((id) => chapterMap[id]).length, []);
  const yearCount = useMemo(() => examQuestions.filter((q) => q.year === year).length, [year]);

  if (!examQuestions.length) {
    return (
      <Screen>
        <PageHead title="歷屆試題" />
        <EmptyState
          icon="library-outline"
          title="歷屆試題正在整理中"
          description="會考 115～103 年的試題會陸續匯入，並對照到課綱章節。"
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHead title="歷屆試題" subtitle="115～103 年會考・每題對照章節，附原卷圖表可點開放大" />
      <View style={{ paddingHorizontal: 18 }}>
        <Card style={{ padding: 16, marginTop: 14 }}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryNum}>{EXAM_YEARS.length}</Text>
              <Text style={styles.summaryLabel}>個年度</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryNum}>{examQuestions.length}</Text>
              <Text style={styles.summaryLabel}>題試題</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryNum}>{coveredChapters}</Text>
              <Text style={styles.summaryLabel}>章有會考紀錄</Text>
            </View>
          </View>
        </Card>

        <Pressable
          testID="open-exam-quiz"
          accessibilityRole="button"
          onPress={() => router.push('/exams/quiz')}
          style={({ pressed }) => [styles.quizCta, pressed && { opacity: 0.9 }]}
        >
          <View style={styles.quizCtaIcon}>
            <Icon name="play" size={19} color={colors.goldInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.quizCtaTitle}>刷歷屆試題測驗</Text>
            <Text style={styles.quizCtaSub}>依年度、科目抽題；答錯自動加入錯題本，可選練習或模擬模式</Text>
          </View>
          <Icon name="chevron-forward" size={17} color={colors.goldInk} />
        </Pressable>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 16 }}
        >
          {EXAM_YEARS.map((y) => (
            <Chip key={y} label={`${y}`} active={y === year} onPress={() => setYear(y)} testID={`exam-year-${y}`} />
          ))}
        </ScrollView>

        <View style={styles.yearHead}>
          <Text style={styles.yearTitle}>{year} 年會考</Text>
          <Text style={styles.yearCount}>{yearCount} 題</Text>
        </View>
        <Card style={{ overflow: 'hidden' }}>
          {SUBJECT_ORDER.map((subject, i) => {
            const paper = examPaper(year, subject);
            if (!paper) return null;
            const s = SUBJECT_TILE[subject];
            return (
              <Pressable
                key={subject}
                testID={`exam-subject-${subject}`}
                onPress={() => router.push(`/exams/paper/${year}/${subject}`)}
                style={({ pressed }) => [
                  styles.subjRow,
                  i < SUBJECT_ORDER.length - 1 && styles.subjRowLine,
                  pressed && { backgroundColor: colors.lineSoft },
                ]}
              >
                <View style={[styles.subjTile, { backgroundColor: s.tint }]}>
                  <Text style={[styles.subjTileText, { color: s.color }]}>{s.icon}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.subjName}>{EXAM_SUBJECTS[subject]}</Text>
                  <Text style={styles.subjHint}>{SUBJECT_HINT[subject]}</Text>
                </View>
                <Text style={styles.subjCount}>{paper.questions.length} 題</Text>
                <Icon name="chevron-forward" size={16} color={colors.chevron} />
              </Pressable>
            );
          })}
        </Card>
        <Text style={styles.footNote}>
          依章節對照：在複習該章節時，會顯示「那年會考出現過」與題目解析。原卷題目、圖表與圖片選項可點一下放大；103 年為掃描原卷頁面。英語聽力測驗需搭配音檔，未收錄。
        </Text>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  summaryItem: { flex: 1, alignItems: 'center', gap: 2 },
  summaryNum: { ...serif(22), color: colors.brand },
  summaryLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  summaryDivider: { width: 1, height: 26, backgroundColor: colors.line },
  quizCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  quizCtaIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  quizCtaTitle: { fontSize: 14.5, fontWeight: '800', color: colors.goldInk },
  quizCtaSub: { fontSize: 11.5, lineHeight: 17, color: colors.goldInk, opacity: 0.9, marginTop: 2 },
  yearHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingBottom: 10 },
  yearTitle: { ...serif(19), color: colors.ink },
  yearCount: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  subjRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  subjRowLine: { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  subjTile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  subjTileText: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900' },
  subjName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  subjHint: { fontSize: 11, color: colors.muted, marginTop: 2 },
  subjCount: { fontSize: 12, color: colors.ink2, fontWeight: '700' },
  footNote: { fontSize: 11, color: colors.muted, lineHeight: 17, marginTop: 12, paddingHorizontal: 2 },
});
