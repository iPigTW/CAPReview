import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskAISheet } from '@/components/AskAISheet';
import { CorrectBurst, CorrectReveal, BounceView } from '@/components/CorrectEffect';
import { ExamImageCard } from '@/components/ExamImage';
import { QuestionFigure } from '@/components/QuestionFigure';
import { Screen } from '@/components/Screen';
import { AppButton, EmptyState, Icon, IconButton, Tag } from '@/components/ui';
import {
  MODE_LABEL,
  QUIZ_KEYS,
  VOL_LABEL,
  bankQuestion,
  chapterMap,
  fmtClock,
  remapExplanationLetters,
  subjectMap,
} from '@/lib/core';
import { examQuestionMap } from '@/lib/exams';
import type { AIAskContext } from '@/lib/aiAsk';
import { NOTE_TEXT_MAX } from '@/lib/notes';
import { playAnswerSound } from '@/lib/sounds';
import { useTheme, useThemedStyles } from '@/store/ui';
import { fonts, type ThemeColors } from '@/lib/theme';
import { loadQuizNotes, saveStoredQuizNote } from '@/services/quizNotes';
import { useStore } from '@/store/store';

type OptState = 'normal' | 'selected' | 'correct' | 'wrong' | 'dim';

const createOptStyles = (
  colors: ThemeColors,
): Record<OptState, { border: string; bg: string; keyBg: string; keyFg: string }> => ({
  normal: { border: colors.line, bg: colors.card, keyBg: colors.surfaceMuted, keyFg: colors.ink2 },
  selected: { border: colors.brand, bg: colors.brandSoft, keyBg: colors.brand, keyFg: colors.white },
  correct: { border: colors.ok, bg: colors.okSoft, keyBg: colors.ok, keyFg: colors.white },
  wrong: { border: colors.bad, bg: colors.badSoft, keyBg: colors.bad, keyFg: colors.white },
  dim: { border: colors.line, bg: colors.card, keyBg: colors.surfaceMuted, keyFg: colors.ink2 },
});

export default function QuizRunScreen() {
  const { colors, sound: soundEnabled } = useTheme();
  const styles = useThemedStyles(createStyles);
  const optStyles = useMemo(() => createOptStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { state, pickOption, nextQuestion, showToast } = useStore();
  const params = useLocalSearchParams<{ from?: string | string[] }>();
  const from = (Array.isArray(params.from) ? params.from[0] : params.from) || '';
  const s = state.session;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [now, setNow] = useState(() => Date.now());
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteError, setNoteError] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [askOpen, setAskOpen] = useState(false);

  // Leaving the run screen always lands on the quiz setup tab. When we came
  // from /quiz we simply pop; otherwise replace the run entry with /quiz.
  const quit = useCallback(() => {
    if (from === 'exam') {
      if (router.canGoBack()) router.back();
      else router.replace('/exams/quiz');
      return;
    }
    if (from === 'plan') {
      if (router.canGoBack()) router.back();
      else router.replace('/plan');
      return;
    }
    if (from === 'bank') {
      if (router.canGoBack()) router.back();
      else router.replace('/mybank');
      return;
    }
    if (from === 'quiz' && router.canGoBack()) router.back();
    else router.replace('/quiz');
  }, [from, router]);
  const quitRef = useRef(quit);
  useEffect(() => {
    quitRef.current = quit;
  }, [quit]);

  // Android hardware back has the same behaviour as the top bar back button.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      quitRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  // Running timer, ticking once per second while the quiz is active.
  const activeId = s && !s.finished ? s.id : null;
  useEffect(() => {
    if (!activeId) return;
    const kickoff = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [activeId]);

  if (!s || !s.items || !s.items.length) {
    return (
      <Screen title="測驗" tabbar={false} onBack={quit}>
        <EmptyState icon="clipboard-outline" title="尚未開始測驗" description="先選好範圍與模式，再開始作答。">
          <AppButton variant="brand" onPress={() => router.replace('/quiz')}>
            前往測驗設定
          </AppButton>
        </EmptyState>
      </Screen>
    );
  }

  if (s.finished) {
    const rid = s.recordId;
    return (
      <Screen title="測驗" tabbar={false} onBack={quit}>
        <EmptyState icon="checkmark" title="這回測驗已結束" description="可以查看成績，或再開一回新的測驗。">
          {rid ? (
            <AppButton variant="accent" onPress={() => router.push(`/result/${rid}`)}>
              查看成績
            </AppButton>
          ) : null}
          <AppButton variant="ghost" onPress={() => router.push('/quiz')}>
            重新選範圍
          </AppButton>
        </EmptyState>
      </Screen>
    );
  }

  const sMode = s.mode;
  const total = s.items.length;
  const index = Math.max(0, Math.min(total - 1, s.index || 0));
  const item = s.items[index];
  const q = bankQuestion(item.quizId, state);
  const examQ = examQuestionMap[item.quizId];

  if (!q) {
    return (
      <Screen title="測驗" tabbar={false} onBack={quit}>
        <EmptyState icon="warning-outline" title="題目資料遺失" description="請重新開始一回測驗。">
          <AppButton variant="brand" onPress={() => router.replace('/quiz')}>
            回測驗設定
          </AppButton>
        </EmptyState>
      </Screen>
    );
  }

  const ch = chapterMap[q.chapterId];
  const subject = subjectMap[q.subjectId];
  const answered = item.recorded === true;
  const isLast = index === total - 1;
  const order = item.order && item.order.length === q.options.length ? item.order : [0, 1, 2, 3];
  const shownPractice = sMode === 'practice' && answered;
  const pictureOptions = !!examQ?.optionsFromImage;
  const askOptions = order.map((oi) => q.options[oi] || '（請見原卷）');
  const askSelected =
    item.chosen != null
      ? `${QUIZ_KEYS[order.indexOf(item.chosen)]}. ${q.options[item.chosen] || '（請見原卷）'}`
      : undefined;
  const askCorrect = shownPractice
    ? `${QUIZ_KEYS[order.indexOf(q.answer)]}. ${q.options[q.answer] || '（請見原卷）'}`
    : undefined;
  const askContext: AIAskContext = {
    mode: 'quiz',
    subject: subject?.name,
    chapter: ch ? `${ch.vol ? `${VOL_LABEL[ch.vol]}・` : ''}${ch.title}` : undefined,
    title: ch?.title ?? (examQ ? `${examQ.year} 年會考 ${examQ.subjectLabel} 第 ${examQ.no} 題` : '我的題庫'),
    scopeLabel: s.scopeLabel,
    passage: examQ?.groupText || undefined,
    question: examQ
      ? examQ.stem || (examQ.groupText ? '' : `第 ${examQ.no} 題：請依上列選文作答。`)
      : q.q,
    options: askOptions,
    selectedOption: askSelected,
    answered: shownPractice,
    correctOption: askCorrect,
    explanation: shownPractice ? remapExplanationLetters(q.explain || '這題的解析正在整理中。', order) : undefined,
    imageNote:
      pictureOptions || examQ?.images.length || examQ?.passageImages.length
        ? '本題含原卷圖片，以上文字可能不完整；請依可讀文字與選項協助，不確定時請說明。'
        : q.figure
          ? `本題附有 AI 示意圖：${q.figure.alt || q.figure.caption || '請依圖形判斷'}。`
          : undefined,
  };

  const handleNext = () => {
    const { progressed, recordId } = nextQuestion();
    if (recordId) {
      router.replace(`/result/${recordId}`);
      return;
    }
    if (progressed) scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const playSfx = (kind: 'correct' | 'wrong' | 'tap') => {
    if (!soundEnabled) return;
    playAnswerSound(kind);
  };

  const handlePick = (displayIndex: number) => {
    if (sMode === 'practice') {
      if (item.recorded) return;
      const pick = order[displayIndex];
      playSfx(pick === q.answer ? 'correct' : 'wrong');
    } else {
      playSfx('tap');
    }
    pickOption(displayIndex);
  };

  const openQuizNote = async () => {
    setNoteError('');
    try {
      const notes = await loadQuizNotes();
      const existing = notes.find((n) => n.sessionId === s.id);
      setNoteId(existing?.id ?? null);
      setNoteText(existing?.text ?? '');
    } catch {
      setNoteId(null);
      setNoteText('');
    }
    setNoteOpen(true);
  };

  const closeQuizNote = () => {
    if (noteSaving) return;
    setNoteOpen(false);
    setNoteError('');
  };

  const saveQuizNote = async () => {
    if (noteSaving) return;
    const text = noteText.trim();
    if (!text) {
      setNoteError('請先輸入筆記內容');
      return;
    }
    setNoteSaving(true);
    try {
      const result = await saveStoredQuizNote({
        ...(noteId ? { id: noteId } : {}),
        sessionId: s.id,
        title: s.scopeLabel || '測驗筆記',
        text,
      });
      if (!result.note) {
        setNoteError('請先輸入筆記內容');
        return;
      }
      setNoteId(result.note.id);
      setNoteText(result.note.text);
      setNoteOpen(false);
      showToast('已儲存測驗筆記');
    } finally {
      setNoteSaving(false);
    }
  };

  const timer = (
    <View style={styles.topRight}>
      <View style={styles.timer} testID="run-timer">
        <Icon name="time-outline" size={14} color={colors.muted} />
        <Text style={styles.timerText}>{fmtClock((now - s.startedAt) / 1000)}</Text>
      </View>
      <IconButton
        name="sparkles-outline"
        accessibilityLabel="問 AI"
        onPress={() => setAskOpen(true)}
        testID="quiz-open-ai"
        buttonSize={34}
      />
      <IconButton
        name="create-outline"
        accessibilityLabel="測驗筆記"
        onPress={() => void openQuizNote()}
        testID="quiz-open-note"
        buttonSize={34}
      />
    </View>
  );

  return (
    <>
    <Screen
      title={examQ ? `會考題・${MODE_LABEL[sMode]}` : MODE_LABEL[sMode]}
      tabbar={false}
      onBack={quit}
      right={timer}
      scrollRef={scrollRef}
    >
      <View style={styles.wrap}>
        {/* Per-question progress */}
        <View style={styles.progress}>
          {s.items.map((it, i) => {
            let bg = colors.track;
            if (it.recorded && it.correct === true) bg = colors.ok;
            else if (it.recorded && it.correct === false) bg = colors.bad;
            else if (i === index) bg = colors.brand;
            else if (sMode === 'mock' && it.chosen != null) bg = colors.brand;
            return <View key={i} style={[styles.progressSeg, { backgroundColor: bg }]} />;
          })}
        </View>

        {/* Meta */}
        <View style={styles.meta}>
          {examQ ? <Tag label={`${examQ.year} 年會考`} variant="gold" /> : null}
          <Tag label={subject?.name ?? ''} bg={subject?.tint} color={subject?.color} />
          {examQ ? (
            <Tag label={`${examQ.subjectLabel}・第 ${examQ.no} 題`} variant="soft" />
          ) : ch ? (
            <Tag label={ch.vol ? VOL_LABEL[ch.vol] : '自訂'} variant="soft" />
          ) : (
            <Tag label="我的題庫" variant="gold" />
          )}
          <Text style={styles.metaTitle}>{ch?.title ?? '自訂題目'}</Text>
          <View style={{ flexGrow: 1 }} />
          <Text style={styles.counter}>
            {index + 1} / {total}
          </Text>
        </View>

        {/* Question: past-exam questions can carry a passage, images and picture options */}
        {examQ ? (
          <View style={{ marginBottom: 14 }}>
            {examQ.passageImages.length ? (
              <View style={{ gap: 8, marginBottom: 12 }}>
                <Text style={styles.sectionLabel}>原卷選文</Text>
                {examQ.passageImages.map((key) => (
                  <ExamImageCard
                    key={key}
                    imageKey={key}
                    kind="passage"
                    testID={`exam-passage-image-${key}`}
                  />
                ))}
              </View>
            ) : examQ.groupText ? (
              <View style={styles.passageCard}>
                <Text style={styles.sectionLabel}>選文</Text>
                <Text style={styles.passageText}>{examQ.groupText}</Text>
              </View>
            ) : null}
            {examQ.images.length ? (
              <View style={{ gap: 8, marginBottom: 12 }}>
                {examQ.images.map((key) => (
                  <ExamImageCard key={key} imageKey={key} kind="question" testID={`exam-image-${key}`} />
                ))}
              </View>
            ) : null}
            {examQ.stem ? (
              <Text style={styles.question}>{examQ.stem}</Text>
            ) : (
              <Text style={styles.passageOnlyHint}>
                {examQ.images.length || examQ.passageImages.length
                  ? '請對照上方原卷圖片作答。'
                  : `第 ${examQ.no} 題：請依上列選文作答。`}
              </Text>
            )}
          </View>
        ) : (
          <>
            <Text style={styles.question}>{q.q}</Text>
            {q.figure ? <QuestionFigure figure={q.figure} /> : null}
          </>
        )}

        {pictureOptions ? (
          <View>
            <View style={styles.pictureHint}>
              <Icon name="image-outline" size={16} color={colors.brand3} />
              <Text style={styles.pictureHintText}>
                本題選項為圖片，請對照上方原卷題目，選出正確答案。
              </Text>
            </View>
            <View style={styles.pictureGrid}>
              {order.map((oi, d) => {
                let st: OptState = 'normal';
                if (shownPractice) {
                  if (oi === q.answer) st = 'correct';
                  else if (oi === item.chosen) st = 'wrong';
                  else st = 'dim';
                } else if (item.chosen === oi) {
                  st = 'selected';
                }
                const palette = optStyles[st];
                const locked = shownPractice;
                return (
                  <Pressable
                    key={`${index}-${d}`}
                    disabled={locked}
                    onPress={() => handlePick(d)}
                    accessibilityRole="button"
                    accessibilityLabel={`選項 ${QUIZ_KEYS[d]}`}
                    accessibilityState={{ selected: item.chosen === oi, disabled: locked }}
                    testID={`opt-${d}`}
                    style={({ pressed }) => [
                      styles.picOpt,
                      st === 'correct' && shownPractice && styles.optCorrectGlow,
                      { borderColor: palette.border, backgroundColor: palette.bg },
                      st === 'dim' && { opacity: 0.55 },
                      pressed && !locked && { transform: [{ scale: 0.97 }] },
                    ]}
                  >
                    <View style={[styles.picOptKey, { backgroundColor: palette.keyBg }]}>
                      <Text style={[styles.picOptKeyText, { color: palette.keyFg }]}>{QUIZ_KEYS[d]}</Text>
                    </View>
                    {shownPractice && st === 'correct' ? (
                      <Icon name="checkmark" size={22} color={colors.ok} />
                    ) : shownPractice && st === 'wrong' ? (
                      <Icon name="close" size={22} color={colors.bad} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          /* Options (chapter quizzes shuffle; past-exam questions keep original A–D order) */
          <View>
            {order.map((oi, d) => {
              const opt = q.options[oi] || '（請見原卷）';
              let st: OptState = 'normal';
              let mark: 'checkmark' | 'close' | null = null;
              if (shownPractice) {
                if (oi === q.answer) {
                  st = 'correct';
                  mark = 'checkmark';
                } else if (oi === item.chosen) {
                  st = 'wrong';
                  mark = 'close';
                } else {
                  st = 'dim';
                }
              } else if (item.chosen === oi) {
                st = 'selected';
              }
              const palette = optStyles[st];
              const locked = shownPractice;
              return (
                <BounceView key={`${index}-${d}`} active={shownPractice && st === 'correct'}>
                  <Pressable
                    disabled={locked}
                    onPress={() => handlePick(d)}
                    accessibilityRole="button"
                    accessibilityLabel={`${QUIZ_KEYS[d]}. ${opt}`}
                    testID={`opt-${d}`}
                    style={({ pressed }) => [
                      styles.opt,
                      st === 'correct' && shownPractice && styles.optCorrectGlow,
                      { borderColor: palette.border, backgroundColor: palette.bg },
                      st === 'dim' && { opacity: 0.62 },
                      pressed && !locked && { transform: [{ scale: 0.985 }] },
                    ]}
                  >
                    <View style={[styles.optKey, { backgroundColor: palette.keyBg }]}>
                      <Text style={[styles.optKeyText, { color: palette.keyFg }]}>{QUIZ_KEYS[d]}</Text>
                    </View>
                    <Text style={styles.optText}>{opt}</Text>
                    <View style={styles.optMark}>
                      {mark ? (
                        <Icon
                          name={mark}
                          size={20}
                          color={st === 'correct' ? colors.ok : colors.bad}
                        />
                      ) : null}
                    </View>
                  </Pressable>
                </BounceView>
              );
            })}
          </View>
        )}

        {/* Practice explanation / mock note */}
        {shownPractice ? (
          <CorrectReveal
            active={item.correct === true}
            burstKey={`${s.id}:${index}`}
            style={styles.explainBox}
          >
            {item.correct === true ? (
              <CorrectBurst active burstKey={`${s.id}:${index}`} />
            ) : null}
            <View style={styles.verdict}>
              <Icon
                name={item.correct === true ? 'checkmark' : 'close'}
                size={18}
                color={item.correct === true ? colors.ok : colors.bad}
              />
              <Text style={[styles.verdictText, { color: item.correct === true ? colors.ok : colors.bad }]}>
                {item.correct === true
                  ? '答對了！'
                  : `答錯了，正確答案是 ${QUIZ_KEYS[order.indexOf(q.answer)]}。`}
              </Text>
              {item.correct === true ? (
                <View style={[styles.correctBadge, { backgroundColor: colors.okSoft }]}>
                  <Text style={[styles.correctBadgeText, { color: colors.ok }]}>+1</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.explainText}>
              <Text style={{ fontWeight: '700' }}>解析：</Text>
              {remapExplanationLetters(q.explain || '這題的解析正在整理中。', order)}
            </Text>
          </CorrectReveal>
        ) : sMode === 'mock' ? (
          <View style={styles.mockNote}>
            <Icon name="information-circle-outline" size={15} color={colors.muted} style={{ marginTop: 2 }} />
            <Text style={[styles.smallMuted, { flex: 1 }]}>
              模擬模式：交卷後才會顯示對錯與解析，可安心作答。
            </Text>
          </View>
        ) : null}

        <View style={styles.aiAskRow}>
          <AppButton
            variant="soft"
            size="sm"
            icon="sparkles-outline"
            onPress={() => setAskOpen(true)}
            testID="quiz-ask-ai"
          >
            問 AI 這題
          </AppButton>
          <Text style={styles.aiAskHint}>
            {shownPractice ? '可問觀念、解題步驟或選項比較' : '已附上題目與選項，不會自動附上答案'}
          </Text>
        </View>

        {/* Footer action */}
        <View style={styles.foot}>
          {sMode === 'practice' ? (
            answered ? (
              <AppButton
                variant="accent"
                size="lg"
                trailingIcon="arrow-forward"
                onPress={handleNext}
                style={{ flex: 1 }}
                testID="next-question"
              >
                {isLast ? '看結果' : '下一題'}
              </AppButton>
            ) : (
              <Text style={styles.footHint}>請選擇一個你認為最正確的答案</Text>
            )
          ) : (
            <AppButton
              variant="accent"
              size="lg"
              trailingIcon="arrow-forward"
              disabled={item.chosen == null}
              onPress={handleNext}
              style={{ flex: 1 }}
              testID="next-question"
            >
              {isLast ? '交卷並看結果' : '下一題'}
            </AppButton>
          )}
        </View>

        <Text style={styles.bottomNote}>
          {sMode === 'practice'
            ? '作答後會立即記錄，答錯的題目自動加入錯題本'
            : '尚未交卷前不顯示答案；可從測驗首頁回到尚未完成的測驗'}
        </Text>
      </View>

      {/* Quiz notes sheet */}
      <Modal
        visible={noteOpen}
        transparent
        animationType="slide"
        onRequestClose={closeQuizNote}
        statusBarTranslucent
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.noteBackdrop}
        >
          <Pressable style={styles.noteBackdropFill} onPress={closeQuizNote}>
            <Pressable
              style={[styles.noteSheet, { paddingBottom: 16 + insets.bottom }]}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.noteHandle} />
              <View style={styles.noteHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.noteTitle}>測驗筆記</Text>
                  <Text style={styles.noteSub}>{s.scopeLabel}・只儲存在這台裝置</Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={closeQuizNote}
                  testID="quiz-note-close"
                  buttonSize={36}
                />
              </View>
              <Text style={styles.noteHint}>
                作答時記下的重點會存在「我的 → 測驗筆記」，下次打開同一回測驗仍可編輯。
              </Text>
              <TextInput
                value={noteText}
                onChangeText={(text) => {
                  setNoteText(text);
                  if (noteError) setNoteError('');
                }}
                placeholder="寫下重點、易錯觀念或下次要複習的地方…"
                placeholderTextColor={colors.placeholder}
                selectionColor={colors.brand}
                multiline
                textAlignVertical="top"
                maxLength={NOTE_TEXT_MAX}
                style={styles.noteInput}
                testID="quiz-note-input"
              />
              <Text style={styles.noteCount}>
                {noteText.length} / {NOTE_TEXT_MAX}
              </Text>
              {noteError ? (
                <View style={styles.noteError} testID="quiz-note-error">
                  <Icon name="warning-outline" size={16} color={colors.bad} />
                  <Text style={styles.noteErrorText}>{noteError}</Text>
                </View>
              ) : null}
              <View style={styles.noteActs}>
                <AppButton
                  variant="ghost"
                  style={{ flex: 1 }}
                  disabled={noteSaving}
                  onPress={closeQuizNote}
                  testID="quiz-note-cancel"
                >
                  取消
                </AppButton>
                <AppButton
                  variant="accent"
                  style={{ flex: 1 }}
                  loading={noteSaving}
                  onPress={() => void saveQuizNote()}
                  testID="quiz-note-save"
                >
                  儲存筆記
                </AppButton>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
    {askOpen ? <AskAISheet context={askContext} onClose={() => setAskOpen(false)} /> : null}
    </>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  wrap: { paddingHorizontal: 18 },
  progress: { flexDirection: 'row', gap: 4, marginBottom: 14 },
  progressSeg: { flex: 1, height: 5, borderRadius: 99 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  metaTitle: { fontSize: 12.5, color: colors.muted, flexShrink: 1 },
  counter: { fontSize: 13, fontWeight: '700', color: colors.brand },
  question: {
    fontFamily: fonts.serif,
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 31,
    color: colors.ink,
    marginBottom: 16,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  optKey: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  optKeyText: { fontSize: 12.5, fontWeight: '800' },
  optText: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 23.25, color: colors.ink },
  optMark: { width: 20, flexShrink: 0, marginTop: 2, alignItems: 'center' },
  explainBox: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.cardWarm,
    borderWidth: 1,
    borderColor: colors.line,
    marginTop: 4,
  },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  verdictText: { fontSize: 14, fontWeight: '800', flex: 1 },
  correctBadge: {
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  correctBadgeText: { fontFamily: fonts.serif, fontSize: 13, fontWeight: '900' },
  optCorrectGlow: Platform.select<ViewStyle>({
    web: { boxShadow: '0 0 0 4px rgba(44, 138, 89, 0.16), 0 8px 22px rgba(44, 138, 89, 0.18)' } as ViewStyle,
    android: { elevation: 6 },
    default: {
      shadowColor: '#2C8A59',
      shadowOpacity: 0.32,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
    },
  }),
  explainText: { fontSize: 13.5, lineHeight: 24.3, color: colors.ink2 },
  mockNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8 },
  smallMuted: { fontSize: 12.5, color: colors.muted, lineHeight: 19.4 },
  foot: { flexDirection: 'row', gap: 10, marginTop: 16 },
  footHint: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12.5,
    color: colors.muted,
    paddingVertical: 12,
  },
  bottomNote: {
    marginTop: 16,
    textAlign: 'center',
    fontSize: 12.5,
    color: colors.muted,
    opacity: 0.85,
    lineHeight: 20,
  },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: colors.muted, letterSpacing: 1 },
  passageCard: {
    gap: 8,
    padding: 14,
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  passageText: { fontSize: 13.5, lineHeight: 24, color: colors.ink2 },
  passageOnlyHint: { fontSize: 13.5, lineHeight: 23, color: colors.muted, fontWeight: '600' },
  pictureHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.bg,
  },
  pictureHintText: { flex: 1, fontSize: 12.5, lineHeight: 20, color: colors.ink2, fontWeight: '600' },
  pictureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  picOpt: {
    flexGrow: 1,
    flexBasis: '22%',
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  picOptKey: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picOptKeyText: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  timerText: { fontSize: 12, color: colors.muted, fontWeight: '600', fontVariant: ['tabular-nums'] },
  noteBackdrop: { flex: 1, backgroundColor: 'rgba(18, 32, 30, 0.5)' },
  noteBackdropFill: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  noteSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  noteHandle: {
    width: 42,
    height: 5,
    borderRadius: 99,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: 10,
  },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink },
  noteSub: { fontSize: 12, color: colors.muted, marginTop: 3, lineHeight: 18 },
  noteHint: { fontSize: 12, color: colors.muted, lineHeight: 19, marginTop: 10 },
  noteInput: {
    minHeight: 150,
    marginTop: 10,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.cardAlt,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 10,
    fontSize: 14,
    lineHeight: 22,
    color: colors.ink,
  },
  noteCount: { fontSize: 11, color: colors.muted, textAlign: 'right', marginTop: 5 },
  noteError: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.badSoft,
  },
  noteErrorText: { flex: 1, fontSize: 12.5, lineHeight: 19, color: colors.bad, fontWeight: '600' },
  noteActs: { flexDirection: 'row', gap: 10, marginTop: 14 },
  aiAskRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  aiAskHint: { flex: 1, minWidth: 120, fontSize: 11.5, lineHeight: 17, color: colors.muted },
});
