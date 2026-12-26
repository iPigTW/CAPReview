import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { AppButton, Card, Chip, Icon, PageHead, SectionHead, shadowStyle } from '@/components/ui';
import {
  COUNT_OPTIONS,
  MODE_LABEL,
  SHORT_NAME,
  VOLS,
  VOL_KEYS,
  activeCustomQuestions,
  quizzesIn,
  scopeLabelOf,
  subjects,
  type Mode,
} from '@/lib/core';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';

export default function QuizScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const router = useRouter();
  const {
    state,
    sel,
    setMode,
    toggleVol,
    allVols: selectAllVols,
    toggleSubj,
    allSubjs: selectAllSubjs,
    setCount,
    launchQuiz,
    showToast,
  } = useStore();

  const avail = quizzesIn(sel.vols, sel.subjects).length;
  const effective = avail ? Math.min(sel.count, avail) : 0;
  const allVols = sel.vols.length === VOL_KEYS.length;
  const allSubs = sel.subjects.length === subjects.length;
  const session = state.session;
  const customCount = activeCustomQuestions(state.customQuestions).length;

  const startQuiz = () => {
    if (!avail) {
      showToast('請先選擇有題目的範圍');
      return;
    }
    const ok = launchQuiz({
      mode: sel.mode,
      vols: sel.vols.slice(),
      subjectIds: sel.subjects.slice(),
      count: Math.min(sel.count, avail),
      label: null,
    });
    if (ok) router.push('/quiz/run?from=quiz');
  };

  return (
    <Screen>
      <PageHead title="測驗" subtitle="選範圍、選模式，每章 4 題，用測驗檢查觀念是否真的會了。" />

      <View style={{ paddingHorizontal: 18 }}>
        <Pressable
          testID="go-exam-quiz"
          accessibilityRole="button"
          onPress={() => router.push('/exams/quiz')}
          style={({ pressed }) => [styles.examLink, pressed && { opacity: 0.9 }]}
        >
          <View style={styles.examLinkIcon}>
            <Icon name="library-outline" size={18} color={colors.brand} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.examLinkTitle}>想直接刷會考歷屆試題？</Text>
            <Text style={styles.examLinkSub}>依年度、科目抽題測驗，答錯自動加入錯題本</Text>
          </View>
          <Icon name="chevron-forward" size={17} color={colors.brand3} />
        </Pressable>
        <Pressable
          testID="go-mybank"
          accessibilityRole="button"
          onPress={() => router.push('/mybank')}
          style={({ pressed }) => [styles.examLink, { marginTop: 10 }, pressed && { opacity: 0.9 }]}
        >
          <View style={[styles.examLinkIcon, { backgroundColor: colors.goldSoft }]}>
            <Icon name="sparkles-outline" size={18} color={colors.goldInk} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.examLinkTitle}>自己出題或 AI 出題</Text>
            <Text style={styles.examLinkSub}>
              {customCount
                ? `我的題庫已有 ${customCount} 題，可直接開始練習`
                : '建立專屬題庫，選答後立即看解析，答錯自動進錯題本'}
            </Text>
          </View>
          <Icon name="chevron-forward" size={17} color={colors.brand3} />
        </Pressable>
        {/* Resume unfinished quiz */}
        {session && !session.finished ? (
          <View style={{ marginTop: 26 }}>
            <Pressable
              onPress={() => router.push('/quiz/run?from=quiz')}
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
        <View style={{ marginTop: 26 }}>
          <SectionHead title="作答模式" />
          <View style={styles.seg}>
            {(['practice', 'mock'] as Mode[]).map((m) => {
              const on = sel.mode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMode(m)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  testID={`mode-${m}`}
                  style={[styles.segBtn, on && styles.segBtnActive]}
                >
                  <Text style={[styles.segText, on && { color: colors.brand }]}>{MODE_LABEL[m]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.modeNote}>
            {sel.mode === 'practice'
              ? '練習模式：選答後立即顯示對錯與解析，適合剛複習完一章。'
              : '模擬模式：全部答完交卷後才看答案與分數，適合考前自我檢測。'}
          </Text>
        </View>

        {/* Volumes */}
        <View style={{ marginTop: 26 }}>
          <FieldLabel
            label="冊別"
            hint={`可多選・已選 ${allVols ? '全部' : `${sel.vols.length} 個`}`}
          />
          <View style={styles.chipWrap}>
            <Chip label="全部" active={allVols} onPress={selectAllVols} testID="all-vols" />
            {VOLS.map((v) => (
              <Chip
                key={v.key}
                label={v.label}
                active={!allVols && sel.vols.includes(v.key)}
                onPress={() => toggleVol(v.key)}
                testID={`quiz-vol-${v.key}`}
              />
            ))}
          </View>
        </View>

        {/* Subjects */}
        <View style={{ marginTop: 26 }}>
          <FieldLabel
            label="科目"
            hint={`可多選・已選 ${allSubs ? `全部 ${subjects.length} 科` : `${sel.subjects.length} 科`}`}
          />
          <View style={styles.chipWrap}>
            <Chip label="全部" active={allSubs} onPress={selectAllSubjs} testID="all-subjs" />
            {subjects.map((s) => (
              <Chip
                key={s.id}
                label={SHORT_NAME[s.id] || s.name}
                active={!allSubs && sel.subjects.includes(s.id)}
                onPress={() => toggleSubj(s.id)}
                testID={`quiz-subj-${s.id}`}
              />
            ))}
          </View>
        </View>

        {/* Count */}
        <View style={{ marginTop: 26 }}>
          <FieldLabel label="題數" hint="每章 4 題，隨機抽題" />
          <View style={styles.chipWrap}>
            {COUNT_OPTIONS.map((n) => {
              const disabled = avail < n;
              const on = !disabled && effective === n;
              return (
                <Chip
                  key={n}
                  label={`${n} 題`}
                  active={on}
                  disabled={disabled}
                  onPress={() => setCount(n)}
                  testID={`count-${n}`}
                />
              );
            })}
          </View>
        </View>

        {/* Summary & start */}
        <View style={{ marginTop: 26 }}>
          <Card style={styles.summaryCard}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.smallMuted}>所選範圍</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 2 }}>
                {scopeLabelOf(sel.vols, sel.subjects)}
              </Text>
              <Text style={[styles.smallMuted, { marginTop: 8 }]}>
                題庫共{' '}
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
            onPress={startQuiz}
            style={{ marginTop: 16 }}
            testID="start-quiz"
          >
            {avail === 0 ? '請先選擇範圍' : '開始測驗'}
          </AppButton>
          {avail === 0 ? (
            <Text style={styles.noScope}>
              目前選擇的冊別與科目沒有對應章節，請調整範圍。
            </Text>
          ) : null}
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
  examLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: 'rgba(22, 78, 74, 0.08)',
  },
  examLinkIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  examLinkTitle: { fontSize: 14, fontWeight: '800', color: colors.brand },
  examLinkSub: { fontSize: 11.5, lineHeight: 17, color: colors.brand3, marginTop: 2 },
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
  },
  fieldLblMain: { fontSize: 13, fontWeight: '800', color: colors.ink, letterSpacing: 0.25 },
  fieldLblHint: { fontSize: 11.5, color: colors.muted, fontWeight: '500' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summaryCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  bigNum: { fontFamily: fonts.serif, fontSize: 26, fontWeight: '900', color: colors.brand, lineHeight: 30 },
  bigUnit: { fontSize: 12, fontWeight: '600', color: colors.muted, marginLeft: 2 },
  noScope: { marginTop: 8, fontSize: 12.5, color: colors.bad, textAlign: 'center' },
});
