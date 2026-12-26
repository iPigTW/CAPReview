/**
 * Home-screen card for the user's custom study plan. Shows today's subjects,
 * chapter/question targets and live completion from actual study activity.
 */
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppButton, Card, Icon, STile, shadowStyle } from '@/components/ui';
import {
  VOL_KEYS,
  planCompletion,
  planProgressFor,
  planTaskSummary,
  planTasksOn,
  planTotals,
  quizzesIn,
  subjectMap,
  todayKey,
  type PlanTask,
} from '@/lib/core';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

const PREVIEW_LIMIT = 4;

export function TodayPlanCard({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { state, launchQuiz, showToast } = useStore();
  const now = new Date();
  const today = todayKey(now);
  const tasks = planTasksOn(state.plan, today).filter((t) => !!subjectMap[t.subjectId]);
  const totals = planTotals(tasks);
  const comp = planCompletion(tasks, planProgressFor(state, today, now));

  const progressParts: string[] = [];
  if (comp.chapters > 0) {
    progressParts.push(`已讀 ${Math.min(comp.read, comp.chapters)} / ${comp.chapters} 章`);
  }
  if (comp.questions > 0) {
    progressParts.push(`已寫 ${Math.min(comp.answered, comp.questions)} / ${comp.questions} 題`);
  }

  const startTask = (task: PlanTask) => {
    const subject = subjectMap[task.subjectId];
    if (!subject) return;
    if (task.questions <= 0) {
      router.push(`/subject/${task.subjectId}`);
      return;
    }
    const count = Math.min(task.questions, quizzesIn(VOL_KEYS.slice(), [task.subjectId]).length);
    const ok = launchQuiz({
      mode: 'practice',
      vols: VOL_KEYS.slice(),
      subjectIds: [task.subjectId],
      count,
      label: `${subject.name}・今日計畫 ${count} 題`,
    });
    if (ok) router.push('/quiz/run?from=plan');
    else showToast('這個科目目前沒有可練習的題目');
  };

  return (
    <Card testID="today-plan-card" style={[styles.card, style]}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <View style={styles.headIcon}>
            <Icon name="calendar-outline" size={17} color={colors.brand} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title}>今日讀書計畫</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {tasks.length
                ? `${tasks.length} 科・讀 ${totals.chapters} 章・寫 ${totals.questions} 題`
                : '今天想讀什麼？先排好再出發'}
            </Text>
          </View>
        </View>
        {tasks.length > 0 ? (
          <Pressable
            onPress={() => router.push('/plan')}
            accessibilityRole="button"
            accessibilityLabel="查看完整讀書計畫"
            testID="today-plan-open"
            style={({ pressed }) => [styles.openBtn, pressed && { opacity: 0.65 }]}
          >
            <Text style={styles.openText}>查看計畫</Text>
            <Icon name="chevron-forward" size={14} color={colors.brand} />
          </Pressable>
        ) : null}
      </View>

      {tasks.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>排好每天要複習的科目、章數與題數，桌面小工具也會同步顯示今天的進度。</Text>
          <AppButton
            variant="accent"
            size="sm"
            icon="add"
            onPress={() => router.push('/plan')}
            testID="today-plan-empty-cta"
            style={{ marginTop: 14 }}
          >
            安排今日計畫
          </AppButton>
        </View>
      ) : (
        <>
          <View style={styles.progressRow}>
            <Text style={styles.progressText} testID="today-plan-progress">
              {progressParts.join('・')}
            </Text>
            <Text style={[styles.pct, comp.done && { color: colors.ok }]}>
              {comp.done ? '今日達標' : `${comp.pct}%`}
            </Text>
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                { width: `${comp.pct}%`, backgroundColor: comp.done ? colors.ok : colors.accent },
              ]}
            />
          </View>

          <View style={styles.tasks}>
            {tasks.slice(0, PREVIEW_LIMIT).map((task) => {
              const subject = subjectMap[task.subjectId];
              const isQuiz = task.questions > 0;
              return (
                <View key={task.subjectId} style={styles.taskRow}>
                  <STile subject={subject} size="sm" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.taskName} numberOfLines={1}>
                      {subject.name}
                    </Text>
                    <Text style={styles.taskMeta} numberOfLines={1}>
                      {planTaskSummary(task)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => startTask(task)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      isQuiz ? `開始 ${subject.name} 今日練習` : `前往 ${subject.name} 複習章節`
                    }
                    testID={`today-plan-start-${task.subjectId}`}
                    style={({ pressed }) => [
                      styles.playBtn,
                      { backgroundColor: isQuiz ? colors.accentSoft : colors.brandSoft },
                      pressed && { transform: [{ scale: 0.94 }] },
                    ]}
                  >
                    <Icon
                      name={isQuiz ? 'play' : 'book-outline'}
                      size={16}
                      color={isQuiz ? colors.accentDeep : colors.brand}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
          {tasks.length > PREVIEW_LIMIT ? (
            <Pressable
              onPress={() => router.push('/plan')}
              accessibilityRole="button"
              testID="today-plan-more"
              style={({ pressed }) => [styles.moreRow, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.moreText}>還有 {tasks.length - PREVIEW_LIMIT} 個科目，查看完整計畫</Text>
              <Icon name="arrow-forward" size={14} color={colors.brand} />
            </Pressable>
          ) : null}
        </>
      )}
    </Card>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 22,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: { fontFamily: fonts.serif, fontSize: 16.5, fontWeight: '900', color: colors.ink, lineHeight: 21 },
  sub: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: colors.brandSoft,
    flexShrink: 0,
  },
  openText: { fontSize: 12, fontWeight: '700', color: colors.brand },
  empty: { marginTop: 12, alignItems: 'flex-start' },
  emptyText: { fontSize: 12.5, color: colors.ink2, lineHeight: 20 },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 14,
  },
  progressText: { fontSize: 12, color: colors.ink2, fontWeight: '600', flexShrink: 1 },
  pct: { fontSize: 12, color: colors.accentDeep, fontWeight: '800' },
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.track,
    overflow: 'hidden',
    marginTop: 6,
  },
  fill: { height: '100%', borderRadius: 999, minWidth: 0 },
  tasks: { marginTop: 12, gap: 2 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  taskName: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 19 },
  taskMeta: { fontSize: 12, color: colors.muted, marginTop: 1 },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...shadowStyle('0 4px 10px rgba(22, 78, 74, 0.08)', '#164E4A', 0.08, 6, 3, 1),
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 6,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.cardAlt,
  },
  moreText: { fontSize: 12, fontWeight: '700', color: colors.brand },
});
