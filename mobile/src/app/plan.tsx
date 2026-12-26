/**
 * Custom study planner: pick a calendar day, add one task per subject with
 * chapter + question targets, track live progress, and preview the Android
 * home-screen widget. The plan is stored in AppState and synced to the cloud.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/Screen';
import {
  AppButton,
  Card,
  Icon,
  IconButton,
  PageHead,
  ProgressBar,
  STile,
  SectionHead,
  Tag,
  shadowStyle,
} from '@/components/ui';
import {
  PLAN_MAX_CHAPTERS,
  PLAN_MAX_QUESTIONS,
  PLAN_QUESTION_STEP,
  SHORT_NAME,
  VOL_KEYS,
  clampPlanChapters,
  clampPlanQuestions,
  dateKey,
  examInfo,
  nextExamDate,
  planCompletion,
  planProgressFor,
  planTaskSummary,
  planTasksOn,
  planTotals,
  quizzesIn,
  subjectMap,
  subjects,
  todayKey,
  weekdayLabel,
  type PlanTask,
} from '@/lib/core';
import { fonts, type ThemeColors } from '@/lib/theme';
import { useStore } from '@/store/store';
import { useTheme, useThemedStyles } from '@/store/ui';

const MONTH_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const QUESTION_PRESETS = [10, 20, 30, 40];
const CHAPTER_PRESETS = [1, 2, 3];
const UPCOMING_LIMIT = 6;

type EditorState = {
  mode: 'add' | 'edit';
  subjectId: string | null;
  chapters: number;
  questions: number;
};

type ConfirmState = { kind: 'task'; subjectId: string } | { kind: 'all' } | null;

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function diffDays(target: string, base: string): number {
  return Math.round((parseDateKey(target).getTime() - parseDateKey(base).getTime()) / 86400000);
}

function monthCells(year: number, month: number): ({ key: string; day: number } | null)[] {
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  return Array.from({ length: totalCells }, (_, i) => {
    const day = i - firstWeekday + 1;
    if (day < 1 || day > daysInMonth) return null;
    return { key: dateKey(new Date(year, month, day)), day };
  });
}

function formatLongDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日（${weekdayLabel(d)}）`;
}

function formatShortDate(key: string): string {
  const d = parseDateKey(key);
  return `${d.getMonth() + 1}/${d.getDate()}（${weekdayLabel(d)}）`;
}

function relativeLabel(key: string, today: string): string {
  const delta = diffDays(key, today);
  if (delta === 0) return '今天';
  if (delta === 1) return '明天';
  if (delta === -1) return '昨天';
  return delta > 0 ? `${delta} 天後` : `已過 ${-delta} 天`;
}

function planFactLine(chapters: number, questions: number): string {
  const parts: string[] = [];
  if (chapters > 0) parts.push(`讀 ${chapters} 章`);
  if (questions > 0) parts.push(`寫 ${questions} 題`);
  return parts.join('・') || '尚未設定';
}

function StepButton({
  icon,
  onPress,
  disabled,
  label,
  testID,
}: {
  icon: 'remove' | 'add';
  onPress: () => void;
  disabled?: boolean;
  label: string;
  testID: string;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.stepBtn,
        disabled && styles.stepBtnDisabled,
        pressed && !disabled && { transform: [{ scale: 0.94 }] },
      ]}
    >
      <Icon name={icon} size={19} color={disabled ? colors.placeholder : colors.brand} />
    </Pressable>
  );
}

export default function PlanScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { state, savePlanTask, removePlanTask, clearStudyPlan, launchQuiz, showToast } = useStore();

  const [today, setToday] = useState(() => todayKey());
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewMonth, setViewMonth] = useState(() => {
    const d = parseDateKey(today);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);

  // Keep the calendar's "today" marker fresh if the screen stays open overnight.
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 60000);
    return () => clearInterval(timer);
  }, []);

  const now = new Date();
  const exam = examInfo(now);
  const examDateKey = dateKey(nextExamDate(now));
  const plan = state.plan;

  const selectedTasks = planTasksOn(plan, selectedDate).filter((t) => !!subjectMap[t.subjectId]);
  const selectedTotals = planTotals(selectedTasks);
  const selectedComp = planCompletion(selectedTasks, planProgressFor(state, selectedDate, now));
  const selectedPast = selectedDate < today;
  const selectedIsToday = selectedDate === today;
  const plannedIds = new Set(selectedTasks.map((t) => t.subjectId));
  const availableSubjects = subjects.filter((s) => !plannedIds.has(s.id));

  const cells = monthCells(viewMonth.year, viewMonth.month);
  const plannedDayKeys = Object.keys(plan.days).filter((k) => (plan.days[k]?.length ?? 0) > 0);
  const totalPlannedDays = plannedDayKeys.length;
  const totalTaskCount = plannedDayKeys.reduce((n, k) => n + plan.days[k].length, 0);
  const upcomingKeys = plannedDayKeys
    .filter((k) => k >= today && k <= examDateKey)
    .sort()
    .slice(0, UPCOMING_LIMIT);

  const todayTasks = planTasksOn(plan, today).filter((t) => !!subjectMap[t.subjectId]);
  const todayTotals = planTotals(todayTasks);
  const todayComp = planCompletion(todayTasks, planProgressFor(state, today, now));

  const viewingCurrentMonth =
    viewMonth.year === now.getFullYear() && viewMonth.month === now.getMonth();

  const selectDate = (key: string) => {
    setSelectedDate(key);
    const d = parseDateKey(key);
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  const goToday = () => selectDate(todayKey());

  const moveMonth = (delta: number) => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const openAdd = () => {
    if (selectedPast) return;
    const first = availableSubjects[0];
    setEditor({ mode: 'add', subjectId: first?.id ?? null, chapters: 1, questions: 10 });
  };

  const openEdit = (task: PlanTask) => {
    if (selectedPast) return;
    setEditor({
      mode: 'edit',
      subjectId: task.subjectId,
      chapters: task.chapters,
      questions: task.questions,
    });
  };

  const patchEditor = (patch: Partial<EditorState>) => {
    setEditor((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const editorValid =
    !!editor && !!editor.subjectId && !!subjectMap[editor.subjectId] && (editor.chapters > 0 || editor.questions > 0);

  const saveEditor = () => {
    if (!editor || !editorValid || !editor.subjectId) return;
    savePlanTask(selectedDate, {
      subjectId: editor.subjectId,
      chapters: clampPlanChapters(editor.chapters),
      questions: clampPlanQuestions(editor.questions),
    });
    setEditor(null);
    showToast(editor.mode === 'edit' ? '已更新計畫' : '已儲存計畫');
  };

  const startTaskQuiz = (task: PlanTask) => {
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
      label: `${subject.name}・計畫 ${count} 題`,
    });
    if (ok) router.push('/quiz/run?from=plan');
    else showToast('這個科目目前沒有可練習的題目');
  };

  const confirmDelete = () => {
    if (!confirmState) return;
    if (confirmState.kind === 'all') {
      clearStudyPlan();
      showToast('已清除全部計畫');
    } else {
      removePlanTask(selectedDate, confirmState.subjectId);
      showToast('已刪除計畫');
    }
    setConfirmState(null);
  };

  const editorSubject = editor?.subjectId ? subjectMap[editor.subjectId] : undefined;
  const confirmTask =
    confirmState?.kind === 'task'
      ? selectedTasks.find((t) => t.subjectId === confirmState.subjectId)
      : undefined;

  return (
    <Screen contentStyle={{ paddingBottom: 30 }}>
      <PageHead
        title="讀書計畫"
        subtitle="自己安排每天要讀哪一科、幾章、寫幾題；實際複習與作答會自動累計進度。"
      />

      {/* Countdown + plan totals */}
      <View style={{ paddingHorizontal: 18 }}>
        <LinearGradient
          colors={['#133F3C', '#1B5A55', '#2A8177']}
          start={{ x: 0.05, y: 0.05 }}
          end={{ x: 0.95, y: 0.95 }}
          style={styles.hero}
        >
          <View style={styles.heroGlow} pointerEvents="none" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroKicker}>國中教育會考</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <Text style={styles.heroLabel}>距會考</Text>
              <Text style={styles.heroNum}>{exam.days}</Text>
              <Text style={styles.heroUnit}>天</Text>
            </View>
            <Text style={styles.heroNote}>{exam.text}・每天前進一點點</Text>
          </View>
          <View style={styles.heroStat}>
            <Text style={styles.heroStatN}>{totalPlannedDays}</Text>
            <Text style={styles.heroStatL}>天已排計畫</Text>
            <View style={styles.heroStatDivider} />
            <Text style={styles.heroStatN}>{totalTaskCount}</Text>
            <Text style={styles.heroStatL}>個科目任務</Text>
          </View>
        </LinearGradient>
      </View>

      {/* Calendar */}
      <View style={styles.wrap}>
        <SectionHead title="選擇日期" right="有安排的日子會顯示圓點" />
        <Card style={styles.calendarCard}>
          <View style={styles.calHead}>
            <IconButton
              name="chevron-back"
              accessibilityLabel="上個月"
              onPress={() => moveMonth(-1)}
              testID="plan-month-prev"
              buttonSize={36}
            />
            <View style={{ alignItems: 'center', flex: 1 }}>
              <Text style={styles.calTitle}>
                {viewMonth.year} 年 {viewMonth.month + 1} 月
              </Text>
              {!viewingCurrentMonth || selectedDate !== today ? (
                <Pressable
                  onPress={goToday}
                  accessibilityRole="button"
                  testID="plan-go-today"
                  hitSlop={6}
                  style={({ pressed }) => [styles.goToday, pressed && { opacity: 0.65 }]}
                >
                  <Text style={styles.goTodayText}>回到今天</Text>
                </Pressable>
              ) : null}
            </View>
            <IconButton
              name="chevron-forward"
              accessibilityLabel="下個月"
              onPress={() => moveMonth(1)}
              testID="plan-month-next"
              buttonSize={36}
            />
          </View>

          <View style={styles.weekRow}>
            {MONTH_WEEKDAYS.map((w) => (
              <Text key={w} style={styles.weekLabel}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.calGrid}>
            {cells.map((cell, idx) => {
              if (!cell) return <View key={`empty-${idx}`} style={styles.dayCell} />;
              const isSelected = cell.key === selectedDate;
              const isToday = cell.key === today;
              const isPast = cell.key < today;
              const isExam = cell.key === examDateKey;
              const hasPlan = (plan.days[cell.key]?.length ?? 0) > 0;
              return (
                <Pressable
                  key={cell.key}
                  onPress={() => selectDate(cell.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatLongDate(cell.key)}${hasPlan ? '，已有計畫' : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  testID={`plan-day-${cell.key}`}
                  style={({ pressed }) => [styles.dayCell, pressed && { opacity: 0.7 }]}
                >
                  <View
                    style={[
                      styles.dayInner,
                      isToday && !isSelected && { borderColor: colors.brand },
                      isExam && !isSelected && { borderColor: colors.gold },
                      isSelected && { backgroundColor: colors.brand, borderColor: colors.brand },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        isPast && !isSelected && { color: colors.placeholder },
                        isExam && !isSelected && { color: colors.goldInk, fontWeight: '900' },
                        isToday && !isSelected && { color: colors.brand, fontWeight: '900' },
                        isSelected && { color: '#fff', fontWeight: '900' },
                      ]}
                    >
                      {cell.day}
                    </Text>
                  </View>
                  {hasPlan ? (
                    <View
                      style={[
                        styles.dayDot,
                        isSelected && { backgroundColor: colors.accent },
                      ]}
                    />
                  ) : (
                    <View style={styles.dayDotEmpty} />
                  )}
                </Pressable>
              );
            })}
          </View>
          <View style={styles.calLegend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.accent }]} />
              <Text style={styles.legendText}>已有計畫</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendRing, { borderColor: colors.gold }]} />
              <Text style={styles.legendText}>會考日</Text>
            </View>
          </View>
        </Card>
      </View>

      {/* Selected day */}
      <View style={styles.wrap}>
        <SectionHead title="當日計畫" right={relativeLabel(selectedDate, today)} />
        <Card style={styles.dayCard} testID="plan-day-card">
          <View style={styles.dayHead}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.dayTitle}>{formatLongDate(selectedDate)}</Text>
              <Text style={styles.daySub}>
                {selectedTasks.length
                  ? `${selectedTasks.length} 科・${planFactLine(selectedTotals.chapters, selectedTotals.questions)}`
                  : selectedPast
                    ? '這天沒有安排計畫'
                    : '這天還沒有安排，先從一科開始吧'}
              </Text>
            </View>
            {selectedIsToday ? <Tag label="今天" variant="gold" /> : null}
            {selectedDate === examDateKey ? <Tag label="會考" variant="accent" /> : null}
          </View>

          {selectedTasks.length > 0 && (selectedIsToday || selectedPast) ? (
            <View style={styles.dayProgress}>
              <View style={styles.dayProgressHead}>
                <Text style={styles.dayProgressLabel}>當日完成進度</Text>
                <Text style={[styles.dayProgressPct, selectedComp.done && { color: colors.ok }]}>
                  {selectedComp.done ? '已完成' : `${selectedComp.pct}%`}
                </Text>
              </View>
              <ProgressBar
                pct={selectedComp.pct}
                color={selectedComp.done ? colors.ok : colors.accent}
                height={7}
              />
              <Text style={styles.dayProgressHint}>
                {[
                  selectedComp.chapters > 0
                    ? `已讀 ${Math.min(selectedComp.read, selectedComp.chapters)} / ${selectedComp.chapters} 章`
                    : null,
                  selectedComp.questions > 0
                    ? `已寫 ${Math.min(selectedComp.answered, selectedComp.questions)} / ${selectedComp.questions} 題`
                    : null,
                ]
                  .filter(Boolean)
                  .join('・')}
                {selectedPast ? '（依當天學習紀錄計算）' : ''}
              </Text>
            </View>
          ) : null}

          {selectedTasks.length === 0 ? (
            <View style={styles.emptyDay}>
              <View style={styles.emptyIcon}>
                <Icon name="calendar-outline" size={24} color={colors.brand} />
              </View>
              <Text style={styles.emptyTitle}>
                {selectedPast ? '過去的日期不能再新增計畫' : '把想讀的科目與題數排進來'}
              </Text>
              <Text style={styles.emptyText}>
                {selectedPast
                  ? '可以點選今天或未來的日期繼續安排。'
                  : '每個科目可以設定要讀幾章、要寫幾題；至少填一項即可。'}
              </Text>
            </View>
          ) : (
            <View style={styles.taskList}>
              {selectedTasks.map((task) => {
                const subject = subjectMap[task.subjectId];
                return (
                  <View key={task.subjectId} style={styles.taskRow}>
                    <Pressable
                      onPress={() => openEdit(task)}
                      disabled={selectedPast}
                      accessibilityRole="button"
                      accessibilityLabel={`編輯 ${subject.name} 計畫`}
                      testID={`plan-task-${task.subjectId}`}
                      style={({ pressed }) => [
                        styles.taskMain,
                        pressed && !selectedPast && { opacity: 0.7 },
                      ]}
                    >
                      <STile subject={subject} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.taskName} numberOfLines={1}>
                          {subject.name}
                        </Text>
                        <Text style={styles.taskMeta}>{planTaskSummary(task)}</Text>
                        {!selectedPast ? <Text style={styles.taskEditHint}>點一下編輯</Text> : null}
                      </View>
                    </Pressable>
                    <View style={styles.taskActions}>
                      {!selectedPast && task.questions > 0 ? (
                        <Pressable
                          onPress={() => startTaskQuiz(task)}
                          accessibilityRole="button"
                          accessibilityLabel={`開始 ${subject.name} 練習`}
                          testID={`plan-start-${task.subjectId}`}
                          style={({ pressed }) => [
                            styles.iconAction,
                            { backgroundColor: colors.accentSoft },
                            pressed && { transform: [{ scale: 0.94 }] },
                          ]}
                        >
                          <Icon name="play" size={16} color={colors.accentDeep} />
                        </Pressable>
                      ) : null}
                      {!selectedPast ? (
                        <Pressable
                          onPress={() => setConfirmState({ kind: 'task', subjectId: task.subjectId })}
                          accessibilityRole="button"
                          accessibilityLabel={`刪除 ${subject.name} 計畫`}
                          testID={`plan-delete-${task.subjectId}`}
                          style={({ pressed }) => [
                            styles.iconAction,
                            { backgroundColor: colors.badSoft },
                            pressed && { transform: [{ scale: 0.94 }] },
                          ]}
                        >
                          <Icon name="trash-outline" size={16} color={colors.bad} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {!selectedPast ? (
            <AppButton
              variant="soft"
              icon="add"
              block
              disabled={availableSubjects.length === 0}
              onPress={openAdd}
              testID="plan-add-task"
              style={{ marginTop: 14 }}
            >
              {availableSubjects.length === 0 ? '9 科都已安排' : '新增科目計畫'}
            </AppButton>
          ) : null}
        </Card>
      </View>

      {/* Upcoming scheduled days */}
      {upcomingKeys.length > 0 ? (
        <View style={styles.wrap}>
          <SectionHead title="接下來的安排" right={`${upcomingKeys.length} 天`} />
          <Card style={{ overflow: 'hidden' }}>
            {upcomingKeys.map((key, idx) => {
              const tasks = planTasksOn(plan, key);
              const totals = planTotals(tasks);
              const selected = key === selectedDate;
              return (
                <Pressable
                  key={key}
                  onPress={() => selectDate(key)}
                  accessibilityRole="button"
                  testID={`plan-upcoming-${key}`}
                  style={({ pressed }) => [
                    styles.upcomingRow,
                    idx < upcomingKeys.length - 1 && styles.rowBorder,
                    selected && { backgroundColor: colors.brandSoft },
                    pressed && { opacity: 0.75 },
                  ]}
                >
                  <View style={styles.upcomingDate}>
                    <Text style={styles.upcomingDay}>{parseDateKey(key).getDate()}</Text>
                    <Text style={styles.upcomingMonth}>{parseDateKey(key).getMonth() + 1} 月</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.upcomingTitleRow}>
                      <Text style={styles.upcomingTitle}>{formatShortDate(key)}</Text>
                      <Tag
                        label={relativeLabel(key, today)}
                        variant={key === today ? 'gold' : 'soft'}
                      />
                    </View>
                    <Text style={styles.upcomingMeta} numberOfLines={2}>
                      {tasks
                        .map((t) => `${SHORT_NAME[t.subjectId] || t.subjectId} ${planTaskSummary(t)}`)
                        .join('・')}
                    </Text>
                    <Text style={styles.upcomingTotals}>
                      合計 {planFactLine(totals.chapters, totals.questions)}
                    </Text>
                  </View>
                  <Icon name="chevron-forward" size={16} color={colors.chevron} />
                </Pressable>
              );
            })}
          </Card>
        </View>
      ) : null}

      {/* Home-screen widget preview + instructions */}
      <View style={styles.wrap}>
        <SectionHead title="桌面小工具" right="今日計畫＋會考倒數" />
        <LinearGradient
          colors={['#133F3C', '#1B5A55', '#2A8177']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.widgetPreview}
          testID="plan-widget-preview"
        >
          <View style={styles.wHead}>
            <Text style={styles.wBrand}>CAPReview</Text>
            <Text style={styles.wDate}>
              {now.getMonth() + 1}/{now.getDate()} 週{weekdayLabel(now)}
            </Text>
          </View>
          <View style={styles.wTopRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.wTitle}>今日讀書計畫</Text>
              <Text style={styles.wSummary} numberOfLines={2}>
                {todayTasks.length
                  ? `${todayTasks.length} 科・讀 ${todayTotals.chapters} 章・寫 ${todayTotals.questions} 題`
                  : '尚未安排，點一下開始規劃'}
              </Text>
            </View>
            <View style={styles.wDdayBox}>
              <Text style={styles.wDday}>距會考 {exam.days} 天</Text>
            </View>
          </View>
          <View style={styles.wDivider} />
          {todayTasks.length === 0 ? (
            <Text style={styles.wEmpty}>今天還沒有讀書計畫{'\n'}點一下，30 秒排好今天的進度</Text>
          ) : (
            todayTasks.slice(0, 2).map((task) => {
              const subject = subjectMap[task.subjectId];
              return (
                <View key={task.subjectId} style={styles.wTask}>
                  <View style={[styles.wBar, { backgroundColor: subject.color }]} />
                  <Text style={styles.wTaskName} numberOfLines={1}>
                    {subject.name}
                  </Text>
                  <Text style={styles.wTaskMeta} numberOfLines={1}>
                    {planTaskSummary(task)}
                  </Text>
                </View>
              );
            })
          )}
          {todayTasks.length > 2 ? (
            <Text style={styles.wMore}>還有 {todayTasks.length - 2} 個科目…</Text>
          ) : null}
          <View style={styles.wFooterRow}>
            {todayTasks.length > 0 ? (
              <Text style={styles.wFooterProgress} numberOfLines={1}>
                {[
                  todayComp.chapters > 0
                    ? `已讀 ${Math.min(todayComp.read, todayComp.chapters)}/${todayComp.chapters} 章`
                    : null,
                  todayComp.questions > 0
                    ? `已寫 ${Math.min(todayComp.answered, todayComp.questions)}/${todayComp.questions} 題`
                    : null,
                ]
                  .filter(Boolean)
                  .join('・')}
              </Text>
            ) : (
              <Text style={styles.wFooterProgress}>點一下安排今天的讀書計畫</Text>
            )}
            <Text style={styles.wFooterArrow}>開啟計畫 →</Text>
          </View>
        </LinearGradient>

        <Card style={styles.stepsCard}>
          <View style={styles.stepsHead}>
            <View style={[styles.stepsIcon, { backgroundColor: colors.goldSoft }]}>
              <Icon name="phone-portrait-outline" size={18} color={colors.goldInk} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.stepsTitle}>把小工具放到 Android 桌面</Text>
              <Text style={styles.stepsSub}>小工具會跟著計畫與每日進度自動更新</Text>
            </View>
          </View>
          <Text style={styles.stepsBody} testID="plan-widget-steps">
            {'1. 在主畫面空白處長按，點選「小工具」\n2. 找到 CAPReview 的「今日讀書計畫」\n3. 拖到桌面即可，可自由調整大小'}
          </Text>
          {Platform.OS !== 'android' ? (
            <Text style={styles.stepsNote}>
              桌面小工具目前提供 Android 版本；在 iOS 與網頁版仍可在 App 內查看今日計畫。
            </Text>
          ) : null}
        </Card>
      </View>

      {totalPlannedDays > 0 ? (
        <Pressable
          onPress={() => setConfirmState({ kind: 'all' })}
          accessibilityRole="button"
          testID="plan-clear-all"
          style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.7 }]}
        >
          <Icon name="trash-outline" size={14} color={colors.muted} />
          <Text style={styles.clearText}>清除全部計畫</Text>
        </Pressable>
      ) : null}

      {/* Add / edit task sheet */}
      <Modal
        visible={!!editor}
        transparent
        animationType="slide"
        onRequestClose={() => setEditor(null)}
        statusBarTranslucent
      >
        <Pressable style={styles.backdrop} onPress={() => setEditor(null)} accessibilityLabel="關閉">
          <Pressable
            style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitle}>
                    {editor?.mode === 'edit' ? '編輯科目計畫' : '新增科目計畫'}
                  </Text>
                  <Text style={styles.sheetDate}>
                    {formatLongDate(selectedDate)}・{relativeLabel(selectedDate, today)}
                  </Text>
                </View>
                <IconButton
                  name="close"
                  accessibilityLabel="關閉"
                  onPress={() => setEditor(null)}
                  testID="plan-editor-close"
                  buttonSize={36}
                />
              </View>

              {editor?.mode === 'edit' && editorSubject ? (
                <>
                  <Text style={styles.fieldLabel}>科目</Text>
                  <View style={styles.lockedSubject}>
                    <STile subject={editorSubject} size="sm" />
                    <Text style={styles.lockedSubjectName}>{editorSubject.name}</Text>
                    <Tag label="編輯中" variant="soft" />
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>要讀哪一科？</Text>
                  <View style={styles.subjGrid}>
                    {subjects.map((s) => {
                      const disabled = plannedIds.has(s.id);
                      const selected = editor?.subjectId === s.id;
                      return (
                        <Pressable
                          key={s.id}
                          disabled={disabled}
                          onPress={() => patchEditor({ subjectId: s.id })}
                          accessibilityRole="button"
                          accessibilityLabel={`${s.name}${disabled ? '（已安排）' : ''}`}
                          accessibilityState={{ selected, disabled }}
                          testID={`plan-subject-${s.id}`}
                          style={({ pressed }) => [
                            styles.subjPick,
                            selected && { borderColor: colors.brand, backgroundColor: colors.brandSoft },
                            disabled && { opacity: 0.32 },
                            pressed && !disabled && { transform: [{ scale: 0.96 }] },
                          ]}
                        >
                          <STile subject={s} size="sm" />
                          <Text
                            style={[styles.subjPickText, selected && { color: colors.brand }]}
                            numberOfLines={1}
                          >
                            {SHORT_NAME[s.id] || s.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.fieldHint}>同一天每個科目只會有一筆計畫，灰色代表已安排。</Text>
                </>
              )}

              <View style={styles.stepBlock}>
                <View style={styles.stepHead}>
                  <View style={[styles.stepIcon, { backgroundColor: colors.brandSoft }]}>
                    <Icon name="book-outline" size={17} color={colors.brand} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.stepTitle}>要讀幾章</Text>
                    <Text style={styles.stepHint}>最多 {PLAN_MAX_CHAPTERS} 章，可設 0 表示只寫題</Text>
                  </View>
                  <View style={styles.stepControl}>
                    <StepButton
                      icon="remove"
                      label="減少章數"
                      testID="plan-chapters-minus"
                      disabled={!editor || editor.chapters <= 0}
                      onPress={() => patchEditor({ chapters: Math.max(0, (editor?.chapters ?? 0) - 1) })}
                    />
                    <Text style={styles.stepValue} testID="plan-chapters-value">
                      {editor?.chapters ?? 0}
                    </Text>
                    <StepButton
                      icon="add"
                      label="增加章數"
                      testID="plan-chapters-plus"
                      disabled={!editor || editor.chapters >= PLAN_MAX_CHAPTERS}
                      onPress={() =>
                        patchEditor({
                          chapters: Math.min(PLAN_MAX_CHAPTERS, (editor?.chapters ?? 0) + 1),
                        })
                      }
                    />
                  </View>
                </View>
                <View style={styles.presetRow}>
                  {CHAPTER_PRESETS.map((n) => {
                    const active = editor?.chapters === n;
                    return (
                      <Pressable
                        key={n}
                        onPress={() => patchEditor({ chapters: n })}
                        accessibilityRole="button"
                        testID={`plan-chapter-preset-${n}`}
                        style={[styles.preset, active && { backgroundColor: colors.brandSoft, borderColor: colors.brand }]}
                      >
                        <Text style={[styles.presetText, active && { color: colors.brand }]}>{n} 章</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.stepBlock}>
                <View style={styles.stepHead}>
                  <View style={[styles.stepIcon, { backgroundColor: colors.accentSoft }]}>
                    <Icon name="create-outline" size={17} color={colors.accentDeep} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.stepTitle}>要寫幾題</Text>
                    <Text style={styles.stepHint}>每次加減 {PLAN_QUESTION_STEP} 題，最多 {PLAN_MAX_QUESTIONS} 題</Text>
                  </View>
                  <View style={styles.stepControl}>
                    <StepButton
                      icon="remove"
                      label="減少題數"
                      testID="plan-questions-minus"
                      disabled={!editor || editor.questions <= 0}
                      onPress={() =>
                        patchEditor({
                          questions: Math.max(0, (editor?.questions ?? 0) - PLAN_QUESTION_STEP),
                        })
                      }
                    />
                    <Text style={styles.stepValue} testID="plan-questions-value">
                      {editor?.questions ?? 0}
                    </Text>
                    <StepButton
                      icon="add"
                      label="增加題數"
                      testID="plan-questions-plus"
                      disabled={!editor || editor.questions >= PLAN_MAX_QUESTIONS}
                      onPress={() =>
                        patchEditor({
                          questions: Math.min(PLAN_MAX_QUESTIONS, (editor?.questions ?? 0) + PLAN_QUESTION_STEP),
                        })
                      }
                    />
                  </View>
                </View>
                <View style={styles.presetRow}>
                  {QUESTION_PRESETS.map((n) => {
                    const active = editor?.questions === n;
                    return (
                      <Pressable
                        key={n}
                        onPress={() => patchEditor({ questions: n })}
                        accessibilityRole="button"
                        testID={`plan-question-preset-${n}`}
                        style={[styles.preset, active && { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}
                      >
                        <Text style={[styles.presetText, active && { color: colors.accentDeep }]}>{n} 題</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {editor && editor.chapters === 0 && editor.questions === 0 ? (
                <Text style={styles.editorWarn}>章節與題數至少要設定一項。</Text>
              ) : null}

              <AppButton
                variant="accent"
                size="lg"
                block
                icon="checkmark"
                disabled={!editorValid}
                onPress={saveEditor}
                testID="plan-save-task"
                style={{ marginTop: 16 }}
              >
                儲存計畫
              </AppButton>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete / clear confirmation sheet */}
      <Modal
        visible={!!confirmState}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmState(null)}
        statusBarTranslucent
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setConfirmState(null)}
          accessibilityLabel="關閉"
        >
          <Pressable
            style={[styles.confirmSheet, { paddingBottom: 22 + insets.bottom }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.confirmTitle}>
              {confirmState?.kind === 'all' ? '清除全部讀書計畫？' : '刪除這筆計畫？'}
            </Text>
            <Text style={styles.confirmBody}>
              {confirmState?.kind === 'all'
                ? '這會刪除所有日期安排的科目、章數與題數，但不會清除已複習章節、錯題本與測驗紀錄。'
                : confirmState?.kind === 'task' && confirmTask
                  ? `${formatLongDate(selectedDate)}・${subjectMap[confirmState.subjectId]?.name ?? ''}：${planTaskSummary(confirmTask)}。刪除後不影響已完成的學習紀錄。`
                  : ''}
            </Text>
            <View style={styles.confirmActs}>
              <AppButton
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => setConfirmState(null)}
                testID="plan-confirm-cancel"
              >
                先不要
              </AppButton>
              <AppButton
                variant="accent"
                style={{ flex: 1 }}
                onPress={confirmDelete}
                testID="plan-confirm-delete"
              >
                {confirmState?.kind === 'all' ? '全部清除' : '刪除'}
              </AppButton>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  wrap: { paddingHorizontal: 18, marginTop: 26 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 16,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderRadius: 24,
    overflow: 'hidden',
    ...shadowStyle('0 14px 30px rgba(19, 63, 60, 0.24)', '#133F3C', 0.24, 15, 14, 6),
  },
  heroGlow: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    right: -58,
    top: -74,
    backgroundColor: 'rgba(242, 193, 78, 0.17)',
  },
  heroKicker: { fontSize: 11.5, color: '#F6D98A', fontWeight: '700', letterSpacing: 1.2 },
  heroLabel: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginBottom: 5, marginRight: 4 },
  heroNum: {
    fontFamily: fonts.serif,
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '900',
    color: '#F2C14E',
    letterSpacing: -0.5,
  },
  heroUnit: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginBottom: 6, marginLeft: 3 },
  heroNote: { fontSize: 11.5, color: 'rgba(255,255,255,0.68)', marginTop: 4, lineHeight: 17 },
  heroStat: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    flexShrink: 0,
  },
  heroStatN: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900', color: '#fff', lineHeight: 23 },
  heroStatL: { fontSize: 10, color: 'rgba(255,255,255,0.72)', marginTop: 1 },
  heroStatDivider: { width: 28, height: 1, backgroundColor: 'rgba(255,255,255,0.18)', marginVertical: 7 },

  calendarCard: { paddingVertical: 12, paddingHorizontal: 10, borderRadius: 22 },
  calHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  calTitle: { fontFamily: fonts.serif, fontSize: 16.5, fontWeight: '900', color: colors.ink },
  goToday: {
    marginTop: 2,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: colors.brandSoft,
  },
  goTodayText: { fontSize: 10.5, fontWeight: '700', color: colors.brand },
  weekRow: { flexDirection: 'row', paddingHorizontal: 2, marginBottom: 2 },
  weekLabel: {
    width: '14.2857%',
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.muted,
    paddingVertical: 4,
  },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 2 },
  dayCell: {
    width: '14.2857%',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayInner: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: { fontSize: 14, fontWeight: '600', color: colors.ink2 },
  dayDot: {
    position: 'absolute',
    bottom: 3,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  dayDotEmpty: { position: 'absolute', bottom: 3, width: 5, height: 5 },
  calLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendRing: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  legendText: { fontSize: 11, color: colors.muted },

  dayCard: { padding: 16, borderRadius: 22 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayTitle: { fontFamily: fonts.serif, fontSize: 18, fontWeight: '900', color: colors.ink, lineHeight: 24 },
  daySub: { fontSize: 12, color: colors.muted, marginTop: 3, lineHeight: 18 },
  dayProgress: { marginTop: 14 },
  dayProgressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  dayProgressLabel: { fontSize: 12, fontWeight: '700', color: colors.ink2 },
  dayProgressPct: { fontSize: 12, fontWeight: '800', color: colors.accentDeep },
  dayProgressHint: { fontSize: 11.5, color: colors.muted, marginTop: 6, lineHeight: 17 },
  emptyDay: { alignItems: 'center', paddingVertical: 18, paddingHorizontal: 8 },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  emptyText: { fontSize: 12.5, color: colors.muted, textAlign: 'center', lineHeight: 20, marginTop: 5 },
  taskList: { marginTop: 10 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  taskMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  taskName: { fontSize: 14.5, fontWeight: '800', color: colors.ink, lineHeight: 20 },
  taskMeta: { fontSize: 12.5, color: colors.brand, fontWeight: '700', marginTop: 2 },
  taskEditHint: { fontSize: 10.5, color: colors.muted, marginTop: 2 },
  taskActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconAction: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  upcomingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  upcomingDate: {
    width: 44,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  upcomingDay: { fontFamily: fonts.serif, fontSize: 18, fontWeight: '900', color: colors.brand, lineHeight: 21 },
  upcomingMonth: { fontSize: 9.5, color: colors.muted, fontWeight: '700' },
  upcomingTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  upcomingTitle: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  upcomingMeta: { fontSize: 12, color: colors.ink2, marginTop: 3, lineHeight: 18 },
  upcomingTotals: { fontSize: 11, color: colors.muted, marginTop: 2 },

  widgetPreview: {
    borderRadius: 24,
    paddingVertical: 16,
    paddingHorizontal: 16,
    overflow: 'hidden',
    ...shadowStyle('0 12px 28px rgba(19, 63, 60, 0.22)', '#133F3C', 0.22, 14, 12, 5),
  },
  wHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wBrand: { fontFamily: fonts.serif, fontSize: 12, fontWeight: '900', color: '#F6D98A', letterSpacing: 0.6 },
  wDate: { fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: '600' },
  wTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 8 },
  wTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: '#fff', lineHeight: 25 },
  wSummary: { fontSize: 11.5, color: 'rgba(255,255,255,0.76)', marginTop: 3, lineHeight: 17 },
  wDdayBox: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(242, 193, 78, 0.17)',
    borderWidth: 1,
    borderColor: 'rgba(242, 193, 78, 0.28)',
    flexShrink: 0,
  },
  wDday: { fontSize: 12, fontWeight: '800', color: '#F6D98A' },
  wDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.14)', marginVertical: 10 },
  wTask: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3.5 },
  wBar: { width: 4, height: 16, borderRadius: 2 },
  wTaskName: { fontSize: 13, fontWeight: '700', color: '#fff', flexShrink: 0, maxWidth: '48%' },
  wTaskMeta: { fontSize: 12, color: 'rgba(255,255,255,0.8)', flexShrink: 1 },
  wEmpty: { fontSize: 12.5, color: 'rgba(255,255,255,0.86)', lineHeight: 20, paddingVertical: 4 },
  wMore: { fontSize: 11.5, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  wFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 11,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  wFooterProgress: { fontSize: 11.5, color: 'rgba(255,255,255,0.8)', fontWeight: '600', flexShrink: 1 },
  wFooterArrow: { fontSize: 11.5, color: '#F6D98A', fontWeight: '800' },

  stepsCard: { marginTop: 12, padding: 15, borderRadius: 20 },
  stepsHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepsIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  stepsTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  stepsSub: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  stepsBody: { fontSize: 12.5, color: colors.ink2, lineHeight: 22, marginTop: 12 },
  stepsNote: { fontSize: 11.5, color: colors.muted, lineHeight: 18, marginTop: 8 },

  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 24,
    paddingVertical: 10,
  },
  clearText: { fontSize: 12.5, color: colors.muted, fontWeight: '600' },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 32, 30, 0.5)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    marginBottom: 10,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 20, fontWeight: '900', color: colors.ink },
  sheetDate: { fontSize: 12, color: colors.muted, marginTop: 3 },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: colors.ink2, marginBottom: 8 },
  fieldHint: { fontSize: 11, color: colors.muted, marginTop: 7, lineHeight: 16 },
  subjGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  subjPick: {
    width: '31.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.cardAlt,
  },
  subjPickText: { fontSize: 12, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  lockedSubject: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  lockedSubjectName: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.ink },
  stepBlock: {
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.lineSoft,
  },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  stepIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  stepTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  stepHint: { fontSize: 10.5, color: colors.muted, marginTop: 2, lineHeight: 15 },
  stepControl: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: { opacity: 0.45 },
  stepValue: {
    minWidth: 34,
    textAlign: 'center',
    fontFamily: fonts.serif,
    fontSize: 20,
    fontWeight: '900',
    color: colors.ink,
  },
  presetRow: { flexDirection: 'row', gap: 7, marginTop: 10, paddingLeft: 43 },
  preset: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
  },
  presetText: { fontSize: 11.5, fontWeight: '700', color: colors.ink2 },
  editorWarn: { fontSize: 12, color: colors.bad, marginTop: 10, fontWeight: '600' },

  confirmSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
  },
  confirmTitle: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '900', color: colors.ink, marginBottom: 8 },
  confirmBody: { fontSize: 13.5, color: colors.ink2, lineHeight: 23.5, marginBottom: 18 },
  confirmActs: { flexDirection: 'row', gap: 10 },
});
