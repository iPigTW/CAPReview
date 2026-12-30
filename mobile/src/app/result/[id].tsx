import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ExamImageCard } from '@/components/ExamImage';
import { QuestionFigure } from '@/components/QuestionFigure';
import { Screen } from '@/components/Screen';
import {
  AppButton,
  Card,
  EmptyState,
  ProgressRing,
  SectionHead,
  Tag,
  shadowStyle,
} from '@/components/ui';
import {
  MODE_LABEL,
  QUIZ_KEYS,
  VOL_LABEL,
  bankQuestion,
  chapterMap,
  findRecord,
  fmtDateTime,
  fmtDuration,
  subjectMap,
} from '@/lib/core';
import { retryParamsForRecord } from '@/lib/examQuiz';
import { examQuestionMap } from '@/lib/exams';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

function resultMessage(pct: number): string {
  if (pct >= 90) return '太厲害了，觀念很扎實！';
  if (pct >= 75) return '很不錯，再針對錯題補強就更好。';
  if (pct >= 60) return '基礎不錯，把錯題解析再看一遍。';
  return '別氣餒，先讀重點再練一次就會進步。';
}

export default function ResultScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state, launchQuiz } = useStore();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) || '';
  const rec = findRecord(state, id);

  if (!rec) {
    return (
      <Screen title="測驗結果">
        <EmptyState icon="bar-chart-outline" title="找不到這筆測驗紀錄" description="紀錄可能已被重設或刪除。">
          <AppButton variant="brand" onPress={() => router.push('/quiz')}>
            重新測驗
          </AppButton>
        </EmptyState>
      </Screen>
    );
  }

  const pct = rec.total ? Math.round((rec.correct / rec.total) * 100) : 0;
  const msg = resultMessage(pct);

  const fromExamScope = rec.retrySpec?.kind === 'exam';
  const fromCustomScope = rec.retrySpec?.kind === 'custom';
  const retry = () => {
    const params = retryParamsForRecord(rec);
    if (params) {
      if (launchQuiz(params)) {
        // Keep /quiz/run query-less for chapter retries (stable deep-link contract);
        // the standalone exam drill uses from=exam and custom quizzes from=bank.
        router.push(
          (fromExamScope ? '/quiz/run?from=exam' : fromCustomScope ? '/quiz/run?from=bank' : '/quiz/run') as never,
        );
      }
      return;
    }
    // Legacy records without a retry spec: redraw from the recorded range.
    const ok = launchQuiz({
      mode: rec.mode,
      vols: rec.vols || [],
      subjectIds: rec.subjectIds || [],
      count: rec.total || 10,
      label: rec.scopeLabel,
    });
    if (ok) router.push('/quiz/run');
  };

  return (
    <Screen title="測驗結果">
      {/* Score hero */}
      <LinearGradient
        colors={['#164E4A', '#226E67']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroGlow} pointerEvents="none" />
        <View style={{ alignItems: 'center' }}>
          <ProgressRing
            size={132}
            stroke={10}
            pct={pct}
            color={colors.gold}
            trackColor="rgba(255,255,255,0.16)"
            innerBg="#174F4B"
            innerInset={10}
          >
            <View style={{ alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <Text style={styles.pctNum}>{pct}</Text>
                <Text style={styles.pctUnit}>%</Text>
              </View>
              <Text style={styles.pctSub}>正確率</Text>
            </View>
          </ProgressRing>
          <Text style={styles.heroH2}>{msg}</Text>
          <Text style={styles.heroP}>
            {rec.scopeLabel}・{MODE_LABEL[rec.mode]}・{fmtDateTime(rec.ts)}
          </Text>
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 18 }}>
        {/* Stats */}
        <Card style={{ paddingVertical: 14, paddingHorizontal: 12, marginTop: 16 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={styles.statBox}>
              <Text style={styles.statN} numberOfLines={1} adjustsFontSizeToFit>
                {rec.correct} / {rec.total}
              </Text>
              <Text style={styles.statL}>答對題數</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statN} numberOfLines={1} adjustsFontSizeToFit>
                {fmtDuration(rec.durationSec)}
              </Text>
              <Text style={styles.statL}>作答時間</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statN}>{rec.wrong.length}</Text>
              <Text style={styles.statL}>答錯或未答</Text>
            </View>
          </View>
        </Card>

        {/* Actions */}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <AppButton
            variant="accent"
            icon="refresh-outline"
            style={{ flex: 1 }}
            onPress={retry}
            testID="retry-record"
          >
            再測一次
          </AppButton>
          <AppButton
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => router.push(fromCustomScope ? '/mybank' : fromExamScope ? '/exams/quiz' : '/quiz')}
          >
            換個範圍
          </AppButton>
        </View>
        <Text style={styles.tinyNote}>答錯的題目已加入錯題本，之後答對會自動移除。</Text>

        {/* Wrong answer review */}
        <View style={{ marginTop: 26 }}>
          <SectionHead
            title={rec.wrong.length ? '錯題檢視' : '全部答對'}
            right={`${rec.wrong.length} 題`}
          />
          {rec.wrong.length === 0 ? (
            <Card style={{ padding: 18, alignItems: 'center' }}>
              <Text style={{ fontSize: 34, marginBottom: 4 }}>🎉</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>這回全對，太棒了！</Text>
              <Text style={[styles.tinyNote, { marginTop: 8, marginBottom: 0 }]}>
                可以換個冊別或挑戰模擬模式，繼續累積實力。
              </Text>
            </Card>
          ) : (
            rec.wrong.map((w, idx) => {
              const q = bankQuestion(w.q, state);
              if (!q) return null;
              const examQ = examQuestionMap[w.q];
              const ch = chapterMap[q.chapterId];
              const subject = subjectMap[q.subjectId];
              const pictureOptions = !!examQ?.optionsFromImage;
              const your =
                w.chosen == null
                  ? '未作答'
                  : pictureOptions
                    ? QUIZ_KEYS[w.chosen]
                    : `${QUIZ_KEYS[w.chosen]}. ${q.options[w.chosen]}`;
              const right = pictureOptions
                ? QUIZ_KEYS[q.answer]
                : `${QUIZ_KEYS[q.answer]}. ${q.options[q.answer]}`;
              return (
                <Card
                  key={`${w.q}-${idx}`}
                  testID={`result-wrong-${w.q}`}
                  style={{ paddingVertical: 16, paddingHorizontal: 17, marginBottom: 10 }}
                >
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    {examQ ? (
                      <>
                        <Tag label={`${examQ.year} 年會考`} variant="gold" />
                        <Tag label={`${examQ.subjectLabel}・第 ${examQ.no} 題`} variant="soft" />
                      </>
                    ) : (
                      <>
                        {subject ? (
                          <Tag label={subject.name} bg={subject.tint} color={subject.color} />
                        ) : null}
                        {ch ? (
                          <Tag label={ch.vol ? VOL_LABEL[ch.vol] : '自訂'} variant="soft" />
                        ) : (
                          <Tag label="我的題庫" variant="gold" />
                        )}
                      </>
                    )}
                    {ch ? (
                      <Pressable onPress={() => router.push(`/chapter/${ch.id}`)} hitSlop={6}>
                        <Text style={styles.chLink}>{ch.title} →</Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.chLink}>自訂題目</Text>
                    )}
                  </View>
                  {examQ &&
                  (examQ.passageImages.length > 0 || examQ.images.length > 0) ? (
                    <View style={{ gap: 8, marginTop: 8 }}>
                      {examQ.passageImages.map((key) => (
                        <ExamImageCard
                          key={key}
                          imageKey={key}
                          kind="passage"
                          testID={`result-wrong-passage-${key}`}
                        />
                      ))}
                      {examQ.images.map((key) => (
                        <ExamImageCard
                          key={key}
                          imageKey={key}
                          kind="question"
                          testID={`result-wrong-image-${key}`}
                        />
                      ))}
                    </View>
                  ) : null}
                  <Text style={styles.reviewQ}>
                    {q.q || (examQ ? `第 ${examQ.no} 題（請對照原卷圖片）` : '')}
                  </Text>
                  {q.figure ? <QuestionFigure figure={q.figure} /> : null}
                  <Text style={[styles.reviewAns, { color: colors.bad }]}>你的答案：{your}</Text>
                  <Text style={[styles.reviewAns, { color: colors.ok }]}>正確答案：{right}</Text>
                  <Text style={styles.reviewExp}>{q.explain || '這題的解析正在整理中。'}</Text>
                  {examQ ? (
                    <Pressable
                      onPress={() => router.push(`/exams/q/${examQ.id}`)}
                      hitSlop={6}
                      testID={`result-wrong-exam-link-${examQ.id}`}
                      style={{ marginTop: 10 }}
                    >
                      <Text style={styles.chLink}>看原卷題目與詳解 →</Text>
                    </Pressable>
                  ) : null}
                </Card>
              );
            })
          )}
        </View>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  hero: {
    marginHorizontal: 18,
    marginTop: 4,
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 20,
    borderRadius: 26,
    overflow: 'hidden',
    ...shadowStyle('0 16px 34px rgba(19, 63, 60, 0.26)', '#133F3C', 0.26, 17, 16, 8),
  },
  heroGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -90,
    top: -110,
    backgroundColor: 'rgba(242, 193, 78, 0.14)',
  },
  pctNum: { fontFamily: fonts.serif, fontSize: 38, fontWeight: '900', lineHeight: 40, color: colors.gold },
  pctUnit: { fontSize: 15, fontWeight: '800', color: colors.gold, marginLeft: 1 },
  pctSub: { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2, letterSpacing: 0.9 },
  heroH2: {
    marginTop: 14,
    fontFamily: fonts.serif,
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: 0.4,
    color: '#fff',
    textAlign: 'center',
  },
  heroP: { marginTop: 6, fontSize: 13, color: 'rgba(255,255,255,0.78)', textAlign: 'center', lineHeight: 20 },
  statBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  statN: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '900',
    color: colors.brand,
    lineHeight: 23,
    textAlign: 'center',
  },
  statL: { fontSize: 11, color: colors.muted, marginTop: 1 },
  tinyNote: {
    marginTop: 8,
    fontSize: 12.5,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 20,
  },
  chLink: { fontSize: 12.5, color: colors.brand2, fontWeight: '600' },
  reviewQ: {
    fontSize: 14.5,
    fontWeight: '700',
    lineHeight: 24,
    color: colors.ink,
    marginTop: 8,
    marginBottom: 10,
  },
  reviewAns: { fontSize: 13, lineHeight: 22, marginTop: 4 },
  reviewExp: {
    fontSize: 13,
    lineHeight: 23.4,
    color: colors.ink2,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
});
