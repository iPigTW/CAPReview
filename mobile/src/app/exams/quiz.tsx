import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { AppButton, Card, Chip, Icon, PageHead, shadowStyle } from '@/components/ui';
import { MODE_LABEL, type Mode } from '@/lib/core';
import {
  EXAM_COUNT_OPTIONS,
  EXAM_FILTER_SUBJECTS,
  buildExamQuizParams,
  examFilterLabel,
  filterExamQuestions,
} from '@/lib/examQuiz';
import { EXAM_SUBJECTS, EXAM_YEARS } from '@/lib/exams';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function ExamQuizSetupScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state, launchQuiz, showToast } = useStore();
  const [mode, setMode] = useState<Mode>('practice');
  const [years, setYears] = useState<number[]>(() => EXAM_YEARS.slice());
  const [subjects, setSubjects] = useState<string[]>(() => EXAM_FILTER_SUBJECTS.slice());
  const [count, setCount] = useState<number>(20);

  const pool = useMemo(() => filterExamQuestions({ years, subjects }), [years, subjects]);
  const avail = pool.length;
  const allYears = years.length === EXAM_YEARS.length;
  const allSubjects = subjects.length === EXAM_FILTER_SUBJECTS.length;
  const effective = count === 0 ? avail : Math.min(count, avail);
  const session = state.session;

  const toggleYear = (y: number) => {
    setYears((prev) => {
      if (prev.length === EXAM_YEARS.length) return [y];
      const next = prev.includes(y) ? prev.filter((v) => v !== y) : [...prev, y];
      return next.length ? next : EXAM_YEARS.slice();
    });
  };

  const toggleSubject = (s: string) => {
    setSubjects((prev) => {
      if (prev.length === EXAM_FILTER_SUBJECTS.length) return [s];
      const next = prev.includes(s) ? prev.filter((v) => v !== s) : [...prev, s];
      return next.length ? next : EXAM_FILTER_SUBJECTS.slice();
    });
  };

  const start = () => {
    const params = buildExamQuizParams({ mode, years, subjects, count });
    if (!params) {
      showToast('這個範圍目前沒有歷屆試題');
      return;
    }
    if (launchQuiz(params)) router.push('/quiz/run?from=exam');
  };

  const continuePath = session?.retrySpec?.kind === 'exam' ? '/quiz/run?from=exam' : '/quiz/run';

  return (
    <Screen>
      <PageHead
        title="刷歷屆試題"
        subtitle="從 115～103 年會考題庫抽題測驗，答錯自動收進錯題本；可選年度、科目、模式與題數。"
      />

      <View style={{ paddingHorizontal: 18 }}>
        {session && !session.finished ? (
          <View style={{ marginTop: 22 }}>
            <Pressable
              onPress={() => router.push(continuePath)}
              accessibilityRole="button"
              testID="continue-quiz"
              style={({ pressed }) => pressed && { transform: [{ scale: 0.985 }] }}
            >
              <View style={styles.continueCard}>
                <View style={styles.continueTile}>
                  <Icon name="play" size={20} color={colors.goldInk} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.continueKicker}>上次測驗還沒完成</Text>
                  <Text style={styles.continueTitle}>
                    {session.scopeLabel}・{MODE_LABEL[session.mode]}
                  </Text>
                  <Text style={styles.smallMuted}>
                    已作答 {session.index} / {session.items.length} 題・點此繼續
                  </Text>
                </View>
                <Icon name="chevron-forward" size={18} color={colors.muted} />
              </View>
            </Pressable>
          </View>
        ) : null}

        {/* Mode */}
        <View style={{ marginTop: 22 }}>
          <FieldLabel label="作答模式" hint="練習可立即看解析；模擬交卷才看分數" />
          <View style={styles.seg}>
            {(['practice', 'mock'] as Mode[]).map((m) => {
              const on = mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  testID={`exam-quiz-mode-${m}`}
                  style={[styles.segBtn, on && styles.segBtnActive]}
                >
                  <Text style={[styles.segText, on && { color: colors.brand }]}>{MODE_LABEL[m]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.modeNote}>
            {mode === 'practice'
              ? '練習模式：選答後立即顯示對錯與解析，答錯的題目自動加入錯題本。'
              : '模擬模式：全部答完交卷後才看答案與分數，適合考前計時自我檢測。'}
          </Text>
        </View>

        {/* Years */}
        <View style={{ marginTop: 24 }}>
          <FieldLabel
            label="年度"
            hint={`可多選・已選 ${allYears ? '全部年度' : `${years.length} 個年度`}`}
          />
          <View style={styles.chipWrap}>
            <Chip
              label="全部"
              active={allYears}
              onPress={() => setYears(EXAM_YEARS.slice())}
              testID="exam-quiz-year-all"
            />
            {EXAM_YEARS.map((y) => (
              <Chip
                key={y}
                label={`${y}`}
                active={!allYears && years.includes(y)}
                onPress={() => toggleYear(y)}
                testID={`exam-quiz-year-${y}`}
              />
            ))}
          </View>
        </View>

        {/* Subjects */}
        <View style={{ marginTop: 24 }}>
          <FieldLabel
            label="科目"
            hint={`可多選・已選 ${allSubjects ? '全部科目' : `${subjects.length} 科`}`}
          />
          <View style={styles.chipWrap}>
            <Chip
              label="全部"
              active={allSubjects}
              onPress={() => setSubjects(EXAM_FILTER_SUBJECTS.slice())}
              testID="exam-quiz-subject-all"
            />
            {EXAM_FILTER_SUBJECTS.map((s) => (
              <Chip
                key={s}
                label={EXAM_SUBJECTS[s]}
                active={!allSubjects && subjects.includes(s)}
                onPress={() => toggleSubject(s)}
                testID={`exam-quiz-subject-${s}`}
              />
            ))}
          </View>
        </View>

        {/* Count */}
        <View style={{ marginTop: 24 }}>
          <FieldLabel label="題數" hint="選「全部」依原卷順序出題；其他題數隨機抽題" />
          <View style={styles.chipWrap}>
            {EXAM_COUNT_OPTIONS.map((n) => {
              const disabled = n > 0 && avail < n;
              const active = n === 0 ? count === 0 || (avail > 0 && effective === avail) : count === n && !disabled;
              return (
                <Chip
                  key={n}
                  label={n === 0 ? '全部（原卷順序）' : `${n} 題`}
                  active={active}
                  disabled={disabled}
                  onPress={() => setCount(n)}
                  testID={`exam-quiz-count-${n === 0 ? 'all' : n}`}
                />
              );
            })}
          </View>
        </View>

        {/* Summary & start */}
        <View style={{ marginTop: 24 }}>
          <Card style={styles.summaryCard}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.smallMuted}>所選範圍</Text>
              <Text style={styles.summaryTitle}>{examFilterLabel(years, subjects)}</Text>
              <Text style={[styles.smallMuted, { marginTop: 8 }]}>
                可抽{' '}
                <Text style={{ color: colors.brand, fontWeight: '700' }}>{avail}</Text> 題・本次抽取{' '}
                <Text style={{ color: colors.accentDeep, fontWeight: '700' }}>{effective}</Text> 題
              </Text>
            </View>
            <View style={{ alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={styles.bigNum}>{effective}</Text>
                <Text style={styles.bigUnit}>題</Text>
              </View>
            </View>
          </Card>

          <AppButton
            variant="accent"
            size="lg"
            block
            icon="play"
            disabled={avail === 0}
            onPress={start}
            style={{ marginTop: 16 }}
            testID="start-exam-quiz"
          >
            {avail === 0 ? '請先選擇範圍' : '開始刷題'}
          </AppButton>
          {avail === 0 ? (
            <Text style={styles.noScope}>
              目前選擇的年度與科目沒有對應試題，請調整範圍。
            </Text>
          ) : null}
          <Text style={styles.footNote}>
            題目與原卷圖片皆來自官方會考歷屆試題；圖片可點一下放大。作答紀錄、錯題會與章節測驗合併統計。
          </Text>
        </View>
      </View>
    </Screen>
  );
}

function FieldLabel({ label, hint }: { label: string; hint: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fieldLbl}>
      <Text style={styles.fieldLblMain}>{label}</Text>
      <Text style={styles.fieldLblHint}>{hint}</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  continueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowStyle('0 6px 22px rgba(22, 78, 74, 0.06)', '#164E4A', 0.06, 11, 6, 2),
  },
  continueTile: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  continueKicker: { fontSize: 12.5, color: colors.goldInk, fontWeight: '700' },
  continueTitle: { fontSize: 14.5, fontWeight: '700', color: colors.ink, marginTop: 2, lineHeight: 21 },
  smallMuted: { fontSize: 12.5, color: colors.muted, lineHeight: 19 },
  seg: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 15,
    backgroundColor: colors.segmentBg,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: colors.card,
    ...shadowStyle('0 2px 8px rgba(22, 78, 74, 0.12)', '#164E4A', 0.12, 5, 2, 2),
  },
  segText: { fontSize: 14, fontWeight: '700', color: colors.ink2 },
  modeNote: { fontSize: 12.5, color: colors.muted, marginTop: 8, lineHeight: 20 },
  fieldLbl: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 9,
    gap: 8,
  },
  fieldLblMain: { fontSize: 13, fontWeight: '800', color: colors.ink, letterSpacing: 0.25 },
  fieldLblHint: { fontSize: 11.5, color: colors.muted, fontWeight: '500', flexShrink: 1, textAlign: 'right' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  summaryTitle: { fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 2 },
  bigNum: { fontFamily: fonts.serif, fontSize: 26, fontWeight: '900', color: colors.brand, lineHeight: 30 },
  bigUnit: { fontSize: 12, fontWeight: '600', color: colors.muted, marginLeft: 2 },
  noScope: { marginTop: 8, fontSize: 12.5, color: colors.bad, textAlign: 'center' },
  footNote: { marginTop: 12, fontSize: 11.5, color: colors.muted, lineHeight: 18, textAlign: 'center' },
});
