import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Card, Icon, ProgressRing } from '@/components/ui';
import { dailyTasks } from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

/** Daily tasks card with the progress ring. `variant="me"` also shows each task's detail text. */
export function DailyCard({
  variant = 'home',
  style,
}: {
  variant?: 'home' | 'me';
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { state } = useStore();
  const tasks = dailyTasks(state);
  const done = tasks.filter((t) => t.done).length;
  const pct = Math.round((done / tasks.length) * 100);

  return (
    <Card style={[styles.card, style]}>
      <ProgressRing
        size={62}
        stroke={6}
        pct={pct}
        color={colors.brand}
        trackColor={colors.track}
        innerBg={colors.cardAlt}
        innerInset={6}
      >
        <Text style={styles.ringText}>
          {done}/{tasks.length}
        </Text>
      </ProgressRing>
      <View style={{ flex: 1, minWidth: 0 }}>
        {variant === 'home' ? (
          <View style={styles.headRow}>
            <Text style={styles.heading}>每日任務</Text>
            <Text style={styles.headNote}>
              {done === tasks.length ? '今天達成，太棒了！' : '完成任務維持連續天數'}
            </Text>
          </View>
        ) : (
          <Text style={styles.heading}>今日任務</Text>
        )}
        <View style={styles.tasks}>
          {tasks.map((t) => (
            <View key={t.key} style={styles.task}>
              <View
                style={[
                  styles.dot,
                  t.done && { backgroundColor: colors.ok, borderColor: colors.ok },
                ]}
              >
                <Icon name="checkmark" size={10} color={t.done ? '#fff' : colors.muted} />
              </View>
              <Text style={[styles.taskText, t.done && styles.taskDone]}>
                {t.label}
                {variant === 'me' ? (
                  <Text style={styles.taskDetail}> {t.text}</Text>
                ) : null}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 18 },
  ringText: { fontFamily: fonts.serif, fontSize: 15, fontWeight: '800', color: colors.ink },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heading: { fontSize: 14.5, fontWeight: '700', color: colors.ink },
  headNote: { fontSize: 12.5, color: colors.muted, flexShrink: 1, textAlign: 'right' },
  tasks: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 10, marginTop: 6 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  taskText: { fontSize: 12.5, color: colors.ink2 },
  taskDone: { color: colors.ok, fontWeight: '700' },
  taskDetail: { color: colors.muted, fontWeight: '500' },
});
