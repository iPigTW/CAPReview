import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Card, EmptyState, Icon, Tag } from '@/components/ui';
import { chapterMap } from '@/lib/core';
import { examPaper, questionHasImages } from '@/lib/exams';
import { serif } from '@/lib/theme';
import { useTheme } from '@/store/ui';

export default function ExamPaperScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ year: string; subject: string }>();
  const year = Number(params.year);
  const paper = examPaper(year, String(params.subject));

  if (!paper) {
    return (
      <Screen title="歷屆試題" back>
        <EmptyState icon="library-outline" title="找不到這份試卷" description="資料可能尚未匯入。" />
      </Screen>
    );
  }

  return (
    <Screen title={`${year} 年・${paper.label}`} back>
      <View style={{ paddingHorizontal: 18 }}>
        <View style={{ paddingTop: 6, paddingBottom: 12, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ ...serif(22), color: colors.ink }}>{year} 年會考</Text>
          <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '700' }}>{paper.label}・{paper.questions.length} 題</Text>
        </View>
        <Card style={{ overflow: 'hidden' }}>
          {paper.questions.map((q, i) => {
            const ch = chapterMap[q.chapterId];
            return (
              <Pressable
                key={q.id}
                testID={`exam-q-${q.no}`}
                onPress={() => router.push(`/exams/q/${q.id}`)}
                style={({ pressed }) => [
                  { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12, alignItems: 'center' },
                  i < paper.questions.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
                  pressed && { backgroundColor: colors.lineSoft },
                ]}
              >
                <View
                  style={{
                    width: 34, height: 34, borderRadius: 10, backgroundColor: colors.brandSoft,
                    alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brand }}>{q.no}</Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text numberOfLines={2} style={{ fontSize: 14, color: colors.ink, lineHeight: 20 }}>
                    {q.stem || q.groupText.split('\n')[0] || `第 ${q.no} 題`}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {ch ? (
                      <Text numberOfLines={1} style={{ fontSize: 11, color: colors.brand3, fontWeight: '700', flexShrink: 1 }}>
                        {ch.title}
                      </Text>
                    ) : null}
                    {q.groupText || q.passageImages.length ? <Tag label="題組" variant="gray" /> : null}
                    {questionHasImages(q) ? (
                      <Tag label="附圖" variant="soft" />
                    ) : q.usable ? null : (
                      <Tag label="需看原卷" variant="accent" />
                    )}
                  </View>
                </View>
                <Icon name="chevron-forward" size={15} color={colors.chevron} />
              </Pressable>
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}
