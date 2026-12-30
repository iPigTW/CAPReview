import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ExamImageCard } from '@/components/ExamImage';
import { QuestionFigure } from '@/components/QuestionFigure';
import { Screen } from '@/components/Screen';
import { AppButton, Card, EmptyState, Icon, PageHead, Tag } from '@/components/ui';
import {
  QUIZ_KEYS,
  VOL_LABEL,
  bankQuestion,
  chapterMap,
  sortedWrongIds,
  subjectMap,
} from '@/lib/core';
import { examQuestionMap } from '@/lib/exams';
import { useTheme, useThemedStyles } from '@/store/ui';
import { type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function WrongbookScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state, launchQuiz, removeWrong } = useStore();
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const ids = sortedWrongIds(state);

  if (!ids.length) {
    return (
      <Screen title="錯題本">
        <EmptyState
          icon="checkmark"
          title="錯題本是空的"
          description="測驗時答錯的題目會自動收進這裡；之後答對同一個觀念，就會自動移除。"
        >
          <AppButton variant="accent" onPress={() => router.push('/quiz')}>
            去測驗練練看
          </AppButton>
        </EmptyState>
      </Screen>
    );
  }

  const startWrongQuiz = () => {
    const top = ids.slice(0, 20);
    const ok = launchQuiz({
      mode: 'practice',
      vols: [],
      subjectIds: [],
      count: top.length,
      explicitIds: top,
      label: '錯題複習',
    });
    if (ok) router.push('/quiz/run');
  };

  return (
    <Screen title="錯題本">
      <View style={{ paddingHorizontal: 18 }}>
        <PageHead
          title="錯題本"
          subtitle={`共 ${ids.length} 題待訂正。看懂解析、重新答對，就能把它從這裡移除。`}
          style={{ paddingHorizontal: 0, paddingTop: 6 }}
        />
        <AppButton
          variant="accent"
          size="lg"
          block
          icon="refresh-outline"
          onPress={startWrongQuiz}
          style={{ marginTop: 16 }}
          testID="start-wrong-quiz"
        >
          開始複習錯題（{Math.min(ids.length, 20)} 題）
        </AppButton>

        <View style={{ marginTop: 26 }}>
          {ids.map((id) => {
            const q = bankQuestion(id, state);
            if (!q) return null;
            const examQ = examQuestionMap[id];
            const ch = chapterMap[q.chapterId];
            const subject = subjectMap[q.subjectId];
            const w = state.wrong[id];
            const pictureOptions = !!examQ?.optionsFromImage;
            const revealed = revealedIds.includes(id);
            const toggleReveal = () =>
              setRevealedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
            return (
              <Card key={id} style={styles.card} testID={`wrong-card-${id}`}>
                <View style={styles.meta}>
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
                  <Tag label={`答錯 ${w.wrongCount || 1} 次`} variant="bad" />
                </View>
                {ch ? (
                  <Pressable onPress={() => router.push(`/chapter/${ch.id}`)} hitSlop={4}>
                    <Text style={styles.chLink}>{ch.title} →</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.chLink}>自訂題目</Text>
                )}
                <Pressable
                  onPress={toggleReveal}
                  accessibilityRole="button"
                  accessibilityLabel={revealed ? '收合選項、答案與解析' : '查看選項、答案與解析'}
                  testID={`wrong-reveal-${id}`}
                >
                  <Text style={styles.q}>
                    {q.q || (examQ ? `第 ${examQ.no} 題（請對照原卷圖片）` : '')}
                  </Text>
                  {q.figure ? <QuestionFigure figure={q.figure} /> : null}
                  {!revealed ? (
                    <View style={styles.revealRow}>
                      <Icon name="eye-outline" size={16} color={colors.brand3} />
                      <Text style={styles.revealText}>點一下查看選項、答案與解析</Text>
                      <Icon name="chevron-down" size={15} color={colors.muted} />
                    </View>
                  ) : null}
                </Pressable>
                {examQ &&
                (examQ.passageImages.length > 0 || examQ.images.length > 0) ? (
                  <View style={{ gap: 8, marginBottom: 10 }}>
                    {examQ.passageImages.map((key) => (
                      <ExamImageCard key={key} imageKey={key} kind="passage" />
                    ))}
                    {examQ.images.map((key) => (
                      <ExamImageCard key={key} imageKey={key} kind="question" />
                    ))}
                  </View>
                ) : null}
                {revealed ? (
                  <Pressable
                    onPress={toggleReveal}
                    accessibilityRole="button"
                    accessibilityLabel="收合選項、答案與解析"
                    testID={`wrong-answer-${id}`}
                  >
                    {pictureOptions ? (
                      <View style={styles.pictureBox}>
                        <Text style={styles.pictureHint}>本題選項為圖片，請對照上方原卷題目。</Text>
                        <Text style={styles.pictureAns}>
                          正確答案：{QUIZ_KEYS[q.answer]}
                          {w.chosen != null ? `・你的答案：${QUIZ_KEYS[w.chosen]}` : ''}
                        </Text>
                      </View>
                    ) : (
                      q.options.map((opt, i) => {
                        const isOk = i === q.answer;
                        const isBad = !isOk && w.chosen === i;
                        return (
                          <View
                            key={i}
                            style={[
                              styles.optLine,
                              isOk && { backgroundColor: colors.okSoft },
                              isBad && { backgroundColor: colors.badSoft },
                            ]}
                          >
                            <Text
                              style={[
                                styles.optText,
                                isOk && { color: colors.ok, fontWeight: '700' },
                                isBad && { color: colors.bad, fontWeight: '700' },
                              ]}
                            >
                              {QUIZ_KEYS[i]}. {opt}
                              {isOk ? '　✓ 正確答案' : isBad ? '　✗ 你的答案' : ''}
                            </Text>
                          </View>
                        );
                      })
                    )}
                    <Text style={styles.exp}>
                      <Text style={{ fontWeight: '700' }}>解析：</Text>
                      {q.explain || '這題的解析正在整理中。'}
                    </Text>
                    <View style={styles.revealFooter}>
                      <Text style={styles.revealFooterText}>收合答案與解析</Text>
                      <Icon name="chevron-up" size={15} color={colors.muted} />
                    </View>
                  </Pressable>
                ) : null}
                <View style={styles.acts}>
                  {examQ ? (
                    <AppButton
                      variant="soft"
                      size="sm"
                      onPress={() => router.push(`/exams/q/${id}`)}
                      testID={`wrong-exam-link-${id}`}
                    >
                      看原卷題目
                    </AppButton>
                  ) : null}
                  <AppButton
                    variant="soft"
                    size="sm"
                    onPress={() => router.push(`/chapter/${ch.id}`)}
                  >
                    看章節重點
                  </AppButton>
                  <AppButton
                    variant="ghost"
                    size="sm"
                    onPress={() => removeWrong(id)}
                    testID={`remove-wrong-${id}`}
                  >
                    已訂正，移除
                  </AppButton>
                </View>
              </Card>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { paddingVertical: 16, paddingHorizontal: 17, marginBottom: 10 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 8 },
  chLink: { fontSize: 12.5, color: colors.brand2, fontWeight: '700', marginBottom: 6 },
  q: { fontSize: 15, fontWeight: '700', lineHeight: 24.75, color: colors.ink, marginBottom: 10 },
  optLine: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 9, marginBottom: 5 },
  optText: { fontSize: 13, lineHeight: 20.8, color: colors.ink2 },
  exp: { fontSize: 13, lineHeight: 23.4, color: colors.ink2, marginTop: 8 },
  pictureBox: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.bg,
    gap: 4,
    marginBottom: 4,
  },
  pictureHint: { fontSize: 12.5, lineHeight: 20, color: colors.muted },
  pictureAns: { fontSize: 13, lineHeight: 21, color: colors.brand, fontWeight: '700' },
  revealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.bg,
  },
  revealText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.ink2, fontWeight: '600' },
  revealFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
    paddingVertical: 4,
  },
  revealFooterText: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  acts: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 12 },
});
