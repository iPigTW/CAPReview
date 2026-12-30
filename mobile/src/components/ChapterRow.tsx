import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, IconButton, STile, Tag, type IconName } from '@/components/ui';
import {
  SHORT_NAME,
  VOL_LABEL,
  chapterMastery,
  subjectMap,
  type AppState,
  type Chapter,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export function MasteryTag({ ch, state }: { ch: Chapter; state: AppState }) {
  const m = chapterMastery(state, ch);
  if (m === null) return <Tag label="未測驗" variant="gray" />;
  if (m === 100) return <Tag label="精熟" variant="ok" />;
  if (m >= 50) return <Tag label="待加強" variant="gold" />;
  return <Tag label="要複習" variant="bad" />;
}

/** One row inside a chapter list (volume, subject, bookmarks). */
export function ChapterRow({
  ch,
  num,
  showSubject = false,
  bookmark = true,
  last = false,
  onPress,
}: {
  ch: Chapter;
  num?: number;
  showSubject?: boolean;
  bookmark?: boolean;
  last?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { state, toggleBookmark } = useStore();
  const subject = subjectMap[ch.subjectId];
  const done = !!state.studied[ch.id];
  const marked = !!state.bookmarks[ch.id];
  const sub = showSubject ? `${ch.vol ? `${VOL_LABEL[ch.vol]}・` : ''}${ch.subtitle}` : ch.subtitle;

  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={ch.title}
        style={({ pressed }) => [styles.main, pressed && { backgroundColor: colors.cardAlt }]}
      >
        <View style={[styles.num, done && { backgroundColor: colors.okSoft }]}>
          {done ? (
            <Icon name="checkmark" size={16} color={colors.ok} />
          ) : (
            <Text style={styles.numText}>{num != null ? num : ch.volIdx}</Text>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{ch.title}</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        </View>
      </Pressable>
      <View style={styles.right}>
        {showSubject ? <Tag label={SHORT_NAME[ch.subjectId] || subject.name} variant="soft" /> : null}
        {ch.custom ? <Tag label="自訂" variant="gray" /> : <MasteryTag ch={ch} state={state} />}
        {bookmark ? (
          <IconButton
            name={marked ? 'bookmark' : 'bookmark-outline'}
            on={marked}
            size={18}
            buttonSize={34}
            accessibilityLabel={marked ? '移除收藏' : '加入收藏'}
            onPress={() => toggleBookmark(ch.id)}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Small subject tile used in list headers. */
export function SubjectDot({ subjectId, size = 'sm' }: { subjectId: string; size?: 'sm' | 'md' | 'lg' }) {
  return <STile subject={subjectMap[subjectId]} size={size} />;
}

export type { IconName };

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 8,
    backgroundColor: colors.card,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingRight: 4,
  },
  num: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  numText: { fontSize: 12, fontWeight: '800', color: colors.ink2 },
  title: { fontSize: 14.5, fontWeight: '700', lineHeight: 20, color: colors.ink },
  sub: { fontSize: 12, color: colors.muted, marginTop: 1 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
});
