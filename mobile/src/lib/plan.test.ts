import { describe, expect, test } from 'bun:test';

import {
  PLAN_MAX_CHAPTERS,
  PLAN_MAX_QUESTIONS,
  PLAN_QUESTION_STEP,
  addDaysToKey,
  buildStudyWidgetSnapshot,
  clearStudyPlanIn,
  dateKey,
  defaultState,
  examInfo,
  isValidPlanDateKey,
  mergeLoadedState,
  nextExamDate,
  normalizePlanTask,
  normalizeStudyPlan,
  planCompletion,
  planProgressFor,
  planTaskSummary,
  planTasksOn,
  planTotals,
  recordAnswerIn,
  removePlanTaskIn,
  savePlanTaskIn,
  visitChapterIn,
  withDaily,
  type AppState,
} from './core';

const NOW = new Date(2026, 11, 23, 12, 0, 0); // 2026-12-23 12:00 local
const TODAY = '2026-12-23';
const DAY2 = '2026-12-24';
const DAY3 = '2026-12-25';

function base(): AppState {
  return withDaily(defaultState(), NOW);
}

describe('study plan data model', () => {
  test('default state and legacy loaded state include an empty plan', () => {
    const fresh = defaultState();
    expect(fresh.plan).toEqual({ days: {}, updatedAt: 0 });
    const legacy = mergeLoadedState({ studied: { 'math-7-1-1': 123 }, daily: { date: TODAY } });
    expect(legacy.plan).toEqual({ days: {}, updatedAt: 0 });
    expect(legacy.studied).toEqual({ 'math-7-1-1': 123 });
  });

  test('date keys and day arithmetic handle month/year/leap boundaries', () => {
    expect(isValidPlanDateKey('2026-12-25')).toBe(true);
    expect(isValidPlanDateKey('2024-02-29')).toBe(true);
    expect(isValidPlanDateKey('2026-02-29')).toBe(false);
    expect(isValidPlanDateKey('2026-13-01')).toBe(false);
    expect(isValidPlanDateKey('bad')).toBe(false);
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToKey('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDaysToKey('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysToKey('2024-02-28', 2)).toBe('2024-03-01');
  });

  test('normalizePlanTask validates subject, clamps ranges and rejects all-zero goals', () => {
    expect(normalizePlanTask({ subjectId: 'math', chapters: 2, questions: 20 })).toEqual({
      subjectId: 'math',
      chapters: 2,
      questions: 20,
    });
    expect(normalizePlanTask({ subjectId: 'math', chapters: 99, questions: 999 })).toEqual({
      subjectId: 'math',
      chapters: PLAN_MAX_CHAPTERS,
      questions: PLAN_MAX_QUESTIONS,
    });
    expect(normalizePlanTask({ subjectId: 'math', chapters: -3, questions: -5 })).toBeNull();
    expect(normalizePlanTask({ subjectId: 'math', chapters: 0, questions: 0 })).toBeNull();
    expect(normalizePlanTask({ subjectId: 'unknown', chapters: 1, questions: 10 })).toBeNull();
    expect(normalizePlanTask({ subjectId: 'chinese', chapters: 1, questions: 0 })).toEqual({
      subjectId: 'chinese',
      chapters: 1,
      questions: 0,
    });
    expect(normalizePlanTask({ subjectId: 'geography', chapters: 0, questions: 10 })).toEqual({
      subjectId: 'geography',
      chapters: 0,
      questions: 10,
    });
    expect(PLAN_QUESTION_STEP).toBe(5);
  });

  test('normalizeStudyPlan drops malformed data, dedupes subjects and sorts by subject order', () => {
    const plan = normalizeStudyPlan({
      updatedAt: 500,
      days: {
        [DAY3]: [
          { subjectId: 'math', chapters: 2, questions: 20 },
          { subjectId: 'unknown', chapters: 1, questions: 10 },
          { subjectId: 'math', chapters: 3, questions: 25 },
          { subjectId: 'geography', chapters: 0, questions: 0 },
          { subjectId: 'english', chapters: -2, questions: 0 },
          { subjectId: 'chinese', chapters: 1, questions: -5 },
        ],
        '2026-02-30': [{ subjectId: 'math', chapters: 1, questions: 10 }],
        'not-a-date': [{ subjectId: 'math', chapters: 1, questions: 10 }],
        [DAY2]: 'oops',
        [TODAY]: [],
      },
    });
    expect(Object.keys(plan.days)).toEqual([DAY3]);
    expect(plan.days[DAY3]).toEqual([
      { subjectId: 'chinese', chapters: 1, questions: 0 },
      { subjectId: 'math', chapters: 3, questions: 25 },
    ]);
    expect(plan.updatedAt).toBe(500);
    expect(normalizeStudyPlan(null)).toEqual({ days: {}, updatedAt: 0 });
    expect(normalizeStudyPlan({ days: 'bad', updatedAt: -1 })).toEqual({ days: {}, updatedAt: 0 });
  });

  test('savePlanTaskIn adds, replaces one subject per day and bumps updatedAt monotonically', () => {
    const s0 = base();
    const s1 = savePlanTaskIn(s0, DAY3, { subjectId: 'english', chapters: 1, questions: 15 }, NOW);
    const s2 = savePlanTaskIn(s1, DAY3, { subjectId: 'math', chapters: 2, questions: 20 }, NOW);
    const s3 = savePlanTaskIn(s2, DAY2, { subjectId: 'chinese', chapters: 1, questions: 0 }, NOW);
    expect(s0.plan.days).toEqual({});
    expect(s1.plan.updatedAt).toBe(NOW.getTime());
    expect(s2.plan.updatedAt).toBe(NOW.getTime() + 1);
    expect(s3.plan.updatedAt).toBe(NOW.getTime() + 2);
    expect(planTasksOn(s3.plan, DAY3)).toEqual([
      { subjectId: 'english', chapters: 1, questions: 15 },
      { subjectId: 'math', chapters: 2, questions: 20 },
    ]);
    expect(planTasksOn(s3.plan, DAY2)).toEqual([{ subjectId: 'chinese', chapters: 1, questions: 0 }]);

    // Replacing the same subject keeps one task and updates the values.
    const s4 = savePlanTaskIn(s3, DAY3, { subjectId: 'english', chapters: 2, questions: 30 }, new Date(NOW.getTime() + 5000));
    expect(s4.plan.days[DAY3]).toEqual([
      { subjectId: 'english', chapters: 2, questions: 30 },
      { subjectId: 'math', chapters: 2, questions: 20 },
    ]);
    expect(s4.plan.updatedAt).toBe(NOW.getTime() + 5000);

    // Values are clamped, zero tasks and unknown subjects are rejected.
    const clamped = savePlanTaskIn(s4, DAY3, { subjectId: 'english', chapters: 50, questions: 500 }, NOW);
    expect(clamped.plan.days[DAY3][0]).toEqual({
      subjectId: 'english',
      chapters: PLAN_MAX_CHAPTERS,
      questions: PLAN_MAX_QUESTIONS,
    });
    expect(savePlanTaskIn(s4, DAY3, { subjectId: 'english', chapters: 0, questions: 0 }, NOW)).toBe(s4);
    expect(savePlanTaskIn(s4, DAY3, { subjectId: 'nope', chapters: 1, questions: 10 }, NOW)).toBe(s4);
    expect(savePlanTaskIn(s4, 'bad-date', { subjectId: 'english', chapters: 1, questions: 10 }, NOW)).toBe(s4);
  });

  test('removePlanTaskIn and clearStudyPlanIn maintain empty-day cleanup and timestamps', () => {
    let s = base();
    s = savePlanTaskIn(s, DAY3, { subjectId: 'math', chapters: 2, questions: 20 }, NOW);
    s = savePlanTaskIn(s, DAY2, { subjectId: 'english', chapters: 1, questions: 10 }, NOW);
    const before = s;
    expect(removePlanTaskIn(s, DAY3, 'english', NOW)).toBe(s);
    const removedOne = removePlanTaskIn(s, DAY3, 'math', NOW);
    expect(removedOne.plan.days[DAY3]).toBeUndefined();
    expect(removedOne.plan.days[DAY2]).toHaveLength(1);
    expect(removedOne.plan.updatedAt).toBe(before.plan.updatedAt + 1);
    expect(removePlanTaskIn(removedOne, DAY2, 'english', NOW).plan).toEqual({
      days: {},
      updatedAt: removedOne.plan.updatedAt + 1,
    });

    const cleared = clearStudyPlanIn(removedOne, new Date(NOW.getTime() + 9000));
    expect(cleared.plan).toEqual({ days: {}, updatedAt: NOW.getTime() + 9000 });
    expect(clearStudyPlanIn(cleared, NOW)).toBe(cleared);
  });

  test('totals, summaries and progress completion work across today/past/future', () => {
    let s = base();
    s = savePlanTaskIn(s, DAY3, { subjectId: 'math', chapters: 2, questions: 20 }, NOW);
    s = savePlanTaskIn(s, DAY3, { subjectId: 'english', chapters: 1, questions: 15 }, NOW);
    const tasks = planTasksOn(s.plan, DAY3);
    expect(planTotals(tasks)).toEqual({ chapters: 3, questions: 35 });
    expect(planTaskSummary({ chapters: 2, questions: 20 })).toBe('讀 2 章・寫 20 題');
    expect(planTaskSummary({ chapters: 1, questions: 0 })).toBe('讀 1 章');
    expect(planTaskSummary({ chapters: 0, questions: 10 })).toBe('寫 10 題');

    // Today reads/answered come from daily; revisiting the same chapter only counts once for `read`.
    s = visitChapterIn(s, 'math-7-1-1', NOW);
    s = visitChapterIn(s, 'math-7-1-1', NOW);
    s = recordAnswerIn(s, 'math-7-1-1-q1', 0, true, NOW);
    s = recordAnswerIn(s, 'math-7-1-1-q2', 0, true, NOW);
    expect(planProgressFor(s, TODAY, NOW)).toEqual({ read: 1, answered: 2 });
    expect(planCompletion(tasks, planProgressFor(s, TODAY, NOW))).toMatchObject({
      chapters: 3,
      questions: 35,
      pct: Math.round(((1 + 2) / 38) * 100),
      done: false,
    });

    // Past dates come from days history; future dates are always zero.
    const pastKey = '2026-12-22';
    const pastNow = new Date(2026, 11, 22, 12, 0, 0);
    const withPastProgress = recordAnswerIn(
      visitChapterIn(s, 'english-7-1-1', pastNow),
      'english-7-1-1-q1',
      0,
      true,
      pastNow,
    );
    expect(planProgressFor(withPastProgress, pastKey, NOW)).toEqual({ read: 1, answered: 1 });
    expect(planProgressFor(withPastProgress, TODAY, NOW)).toEqual({ read: 0, answered: 0 });
    expect(planProgressFor(withPastProgress, DAY2, NOW)).toEqual({ read: 0, answered: 0 });

    // Completion clamps over-achievement and marks done at 100%.
    expect(planCompletion(tasks, { read: 99, answered: 99 })).toMatchObject({ pct: 100, done: true });
    expect(planCompletion([], { read: 0, answered: 0 })).toMatchObject({ pct: 0, done: false });
    expect(
      planCompletion([{ subjectId: 'math', chapters: 0, questions: 20 }], { read: 5, answered: 10 }),
    ).toMatchObject({ pct: 50, done: false });
  });

  test('widget snapshot includes today and upcoming days, exam date and today\'s progress', () => {
    let s = base();
    s = savePlanTaskIn(s, '2026-12-22', { subjectId: 'chinese', chapters: 1, questions: 5 }, NOW); // past -> excluded
    s = savePlanTaskIn(s, TODAY, { subjectId: 'math', chapters: 2, questions: 20 }, NOW);
    s = savePlanTaskIn(s, TODAY, { subjectId: 'english', chapters: 0, questions: 10 }, NOW);
    s = savePlanTaskIn(s, DAY3, { subjectId: 'history', chapters: 1, questions: 0 }, NOW);
    s = visitChapterIn(s, 'math-7-1-1', NOW);
    s = recordAnswerIn(s, 'math-7-1-1-q1', 0, true, NOW);
    s = recordAnswerIn(s, 'math-7-1-1-q2', 0, false, NOW);

    const snap = buildStudyWidgetSnapshot(s, NOW);
    expect(snap.v).toBe(1);
    expect(snap.generatedAt).toBe(NOW.getTime());
    expect(snap.examDate).toBe(dateKey(nextExamDate(NOW)));
    expect(snap.examDateMs).toBe(nextExamDate(NOW).getTime());
    expect(Object.keys(snap.days)).toEqual([TODAY, DAY3]);
    expect(snap.days[TODAY]).toEqual([
      {
        subjectId: 'english',
        name: '英語文',
        shortName: '英文',
        color: '#2F6FED',
        chapters: 0,
        questions: 10,
      },
      {
        subjectId: 'math',
        name: '數學',
        shortName: '數學',
        color: '#5B4BE8',
        chapters: 2,
        questions: 20,
      },
    ]);
    expect(snap.progress).toEqual({ date: TODAY, read: 1, answered: 2 });
    expect(JSON.parse(JSON.stringify(snap))).toEqual(snap);

    // A stale daily record (yesterday) must not leak progress into today's widget.
    const stale: AppState = { ...s, daily: { ...s.daily, date: '2026-12-22', read: 9, answered: 9 } };
    const freshSnap = buildStudyWidgetSnapshot(stale, NOW);
    expect(freshSnap.progress).toEqual({ date: TODAY, read: 0, answered: 0 });
  });

  test('exam countdown stays aligned with nextExamDate around the exam day', () => {
    const examDay = nextExamDate(NOW);
    expect(dateKey(examDay)).toBe('2027-05-15');
    expect(examInfo(examDay).days).toBe(0);
    const dayAfter = new Date(2027, 4, 16, 9, 0, 0);
    expect(dateKey(nextExamDate(dayAfter))).toBe('2028-05-20');
    expect(examInfo(dayAfter).days).toBe(370);
  });
});
