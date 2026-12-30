import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import {
  AppButton,
  Chip,
  PageHead,
  ProgressBar,
  STile,
  SectionHead,
  Tag,
  cardShadow,
} from '@/components/ui';
import {
  DOMAINS,
  VOLS,
  chapters,
  courseMastery,
  studiedCount,
  subjects,
  volChapters,
  type Subject,
} from '@/lib/core';
import { useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function SubjectsScreen() {
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const { state } = useStore();
  const [subjFilter, setSubjFilter] = useState('all');

  const list = subjects.filter((s) => subjFilter === 'all' || s.domain === subjFilter);

  return (
    <Screen>
      <PageHead title="複習" subtitle="依科目、冊別或章節，挑選今天想複習的範圍。" />

      {/* Volumes */}
      <View style={{ marginTop: 26 }}>
        <View style={{ paddingHorizontal: 18 }}>
          <SectionHead title="依冊別複習" right="跨科統整" />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipScroll}
        >
          {VOLS.map((v) => {
            const listV = volChapters[v.key];
            return (
              <Chip
                key={v.key}
                label={v.label}
                count={`${studiedCount(state, listV)}/${listV.length}`}
                onPress={() => router.push(`/volume/${v.key}`)}
              />
            );
          })}
        </ScrollView>
      </View>

      {/* Subjects */}
      <View style={styles.section}>
        <View style={{ paddingHorizontal: 18 }}>
          <SectionHead title="科目" right={`共 ${subjects.length} 科・${chapters.length} 章`} />
        </View>
        <View style={styles.wrap}>
          <View style={styles.chipWrap}>
            <Chip
              label="全部"
              active={subjFilter === 'all'}
              onPress={() => setSubjFilter('all')}
              testID="filter-all"
            />
            {DOMAINS.map((d) => {
              const count = subjects.filter((s) => s.domain === d.id).length;
              if (!count) return null;
              return (
                <Chip
                  key={d.id}
                  label={d.label}
                  active={subjFilter === d.id}
                  onPress={() => setSubjFilter(d.id)}
                  testID={`filter-${d.id}`}
                />
              );
            })}
            {subjects.some((s) => s.custom) ? (
              <Chip
                label="自訂"
                count={`${subjects.filter((s) => s.custom).length}`}
                active={subjFilter === 'custom'}
                onPress={() => setSubjFilter('custom')}
                testID="filter-custom"
              />
            ) : null}
          </View>
          <AppButton
            variant="soft"
            icon="add-outline"
            onPress={() => router.push('/custom-curriculum')}
            testID="subjects-custom-curriculum"
            style={{ marginBottom: 14 }}
          >
            新增自訂科目與章節
          </AppButton>

          {list.map((s) => (
            <SubjectCard
              key={s.id}
              subject={s}
              state={state}
              onPress={() => router.push(`/subject/${s.id}`)}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}

function SubjectCard({
  subject: s,
  state,
  onPress,
}: {
  subject: Subject;
  state: ReturnType<typeof useStore>['state'];
  onPress: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const st = studiedCount(state, s.chapters);
  const total = s.count;
  const pct = total ? Math.round((st / total) * 100) : 0;
  const m = courseMastery(state, s);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={s.name}>
      {({ pressed }) => (
        <View style={[styles.subjCard, pressed && { transform: [{ scale: 0.985 }] }]}>
          <STile subject={s} size="lg" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <Text style={styles.subjName}>{s.name}</Text>
              <Tag label={s.domainLabel} variant="gray" />
            </View>
            <Text style={styles.subjTagline}>{s.tagline}</Text>
            <View style={styles.subjMeta}>
              <ProgressBar pct={pct} color={s.color} style={{ flex: 1 }} />
              <Text style={styles.subjPct}>
                {st}/{total} 章・精熟 {m}%
              </Text>
            </View>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  section: { marginTop: 26 },
  wrap: { paddingHorizontal: 18 },
  chipScroll: { paddingHorizontal: 18, paddingTop: 2, paddingBottom: 6, gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  subjCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginBottom: 10,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.06)',
    ...cardShadow,
  },
  subjName: { fontFamily: fonts.sans, fontSize: 16, fontWeight: '800', lineHeight: 21.5, color: colors.ink },
  subjTagline: { fontSize: 12.5, color: colors.muted, marginTop: 1, lineHeight: 19 },
  subjMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  subjPct: { fontSize: 11.5, color: colors.muted, fontWeight: '700', textAlign: 'right', flexShrink: 0 },
});
