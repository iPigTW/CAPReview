import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { ExamImageCard } from '@/components/ExamImage';
import { Screen } from '@/components/Screen';
import { AppButton, Card, EmptyState, Icon, Tag } from '@/components/ui';
import { chapterMap } from '@/lib/core';
import {
  EXAM_ANSWER_KEYS,
  examDisplayNote,
  examPaper,
  examQuestionMap,
  questionHasImages,
} from '@/lib/exams';
import { useTheme } from '@/store/ui';

export default function ExamQuestionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const q = examQuestionMap[String(params.id)];

  if (!q) {
    return (
      <Screen title="歷屆試題" back>
        <EmptyState icon="library-outline" title="找不到這道題目" description="資料可能尚未匯入。" />
      </Screen>
    );
  }

  const ch = chapterMap[q.chapterId];
  const paper = examPaper(q.year, q.subject);
  const idx = paper ? paper.questions.findIndex((x) => x.id === q.id) : -1;
  const prev = paper && idx > 0 ? paper.questions[idx - 1] : null;
  const next = paper && idx >= 0 && idx < paper.questions.length - 1 ? paper.questions[idx + 1] : null;
  const hasImages = questionHasImages(q);
  const note = examDisplayNote(q);

  return (
    <Screen title={`${q.year} 年・${q.subjectLabel}・第 ${q.no} 題`} back>
      <View style={{ paddingHorizontal: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', paddingTop: 4 }}>
          <Tag label={`${q.year} 年會考`} variant="gold" />
          <Tag label={q.subjectLabel} variant="soft" />
          {q.groupText || q.passageImages.length ? <Tag label="題組" variant="gray" /> : null}
          {hasImages ? <Tag label="附原卷圖" variant="soft" /> : null}
        </View>

        {q.passageImages.length ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 1 }}>
              原卷選文
            </Text>
            {q.passageImages.map((key) => (
              <ExamImageCard
                key={key}
                imageKey={key}
                kind="passage"
                testID={`exam-passage-image-${key}`}
              />
            ))}
          </View>
        ) : q.groupText ? (
          <Card style={{ padding: 16, gap: 8 }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 1 }}>選文</Text>
            <Text style={{ fontSize: 14, lineHeight: 23, color: colors.ink2 }}>{q.groupText}</Text>
          </Card>
        ) : null}

        <Card style={{ padding: 16, gap: 12 }}>
          {q.stem ? (
            <Text style={{ fontSize: 15, lineHeight: 24, color: colors.ink, fontWeight: '600' }}>{q.stem}</Text>
          ) : (
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {q.images.length
                ? `第 ${q.no} 題：請對照下方原卷題目作答。`
                : `第 ${q.no} 題：請依上列選文作答。`}
            </Text>
          )}

          {q.images.length ? (
            <View style={{ gap: 8 }}>
              {q.images.map((key) => (
                <ExamImageCard key={key} imageKey={key} kind="question" testID={`exam-image-${key}`} />
              ))}
            </View>
          ) : null}

          {q.optionsFromImage ? (
            <View
              testID="exam-options-image-hint"
              style={{
                gap: 8,
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.bg,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="image-outline" size={17} color={colors.brand3} />
                <Text style={{ flex: 1, fontSize: 13, lineHeight: 20, color: colors.ink2, fontWeight: '600' }}>
                  本題選項為圖片，請對照上方原卷題目作答。
                </Text>
              </View>
              {q.answer >= 0 ? (
                <View
                  testID="exam-answer"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingVertical: 8,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    backgroundColor: colors.okSoft,
                  }}
                >
                  <Icon name="checkmark-circle" size={18} color={colors.ok} />
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.ok }}>
                    正確答案：{EXAM_ANSWER_KEYS[q.answer]}
                  </Text>
                </View>
              ) : (
                <Text style={{ fontSize: 12.5, color: colors.muted }}>答案請對照原卷。</Text>
              )}
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {q.options.map((opt, i) => {
                const correct = i === q.answer;
                return (
                  <View
                    key={i}
                    testID={`exam-opt-${i}`}
                    style={{
                      flexDirection: 'row',
                      gap: 10,
                      padding: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: correct ? colors.ok : colors.line,
                      backgroundColor: correct ? colors.okSoft : colors.card,
                    }}
                  >
                    <Text style={{ width: 18, fontWeight: '800', color: correct ? colors.ok : colors.ink2 }}>
                      {EXAM_ANSWER_KEYS[i]}
                    </Text>
                    <Text style={{ flex: 1, fontSize: 14, lineHeight: 21, color: colors.ink }}>
                      {opt || '（請見原卷）'}
                    </Text>
                    {correct ? <Icon name="checkmark-circle" size={18} color={colors.ok} /> : null}
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        <Card style={{ padding: 16, gap: 8, borderLeftWidth: 3, borderLeftColor: colors.accent }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: colors.accent, letterSpacing: 1 }}>解析</Text>
          <Text testID="exam-explain" style={{ fontSize: 14, lineHeight: 23, color: colors.ink2 }}>
            {q.explain || '這題的解析正在整理中。'}
          </Text>
          {note ? (
            <Text testID="exam-note" style={{ fontSize: 12, lineHeight: 19, color: colors.muted }}>
              {note}
            </Text>
          ) : null}
        </Card>

        {ch ? (
          <Pressable
            testID="exam-chapter-link"
            onPress={() => router.push(`/chapter/${ch.id}`)}
            style={({ pressed }) => [
              {
                flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14,
                backgroundColor: colors.brandSoft, borderRadius: 14,
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Icon name="book-outline" size={18} color={colors.brand} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.brand3 }}>對應章節</Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.brand }}>{ch.title}</Text>
            </View>
            <Icon name="chevron-forward" size={15} color={colors.brand3} />
          </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, paddingTop: 2 }}>
          <View style={{ flex: 1 }}>
            <AppButton
              variant="ghost"
              disabled={!prev}
              onPress={() => prev && router.replace(`/exams/q/${prev.id}`)}
              testID="exam-prev"
            >
              ← 上一題
            </AppButton>
          </View>
          <View style={{ flex: 1 }}>
            <AppButton
              variant="ghost"
              disabled={!next}
              onPress={() => next && router.replace(`/exams/q/${next.id}`)}
              testID="exam-next"
            >
              下一題 →
            </AppButton>
          </View>
        </View>
        <Text style={{ fontSize: 11, color: colors.muted, textAlign: 'center', lineHeight: 17 }}>
          題目來源：{q.year} 年國中教育會考・{rqLabel(q.subjectLabel)}試題本（教育部國教署／臺師大心測中心公開試題）
        </Text>
      </View>
    </Screen>
  );
}

function rqLabel(s: string): string {
  return s === '英語' ? '英語閱讀' : s === '數學' ? '數學' : s === '社會' ? '社會' : s === '自然' ? '自然' : '國文';
}
