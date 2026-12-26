import { describe, expect, test } from 'bun:test';

import {
  advanceSession,
  applyPick,
  bankQuestion,
  chapterMap,
  createSession,
  defaultState,
  isExamQuestionId,
  recordAnswerIn,
  sortedWrongIds,
  subjectMap,
  withDaily,
  type AppState,
  type HistoryRecord,
} from './core';
import {
  EXAM_FILTER_SUBJECTS,
  buildChapterQuizParams,
  buildExamQuizParams,
  chapterExamCountChoices,
  examFilterLabel,
  filterExamQuestions,
  retryParamsForRecord,
} from './examQuiz';
import { EXAM_YEARS, examByChapter, examQuestionMap } from './exams';

const NOW = new Date(2026, 11, 25, 10, 0, 0);

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function base(): AppState {
  return withDaily(defaultState(), NOW);
}

function finishByAnswering(state: AppState, mode: 'practice' | 'mock', offsetMs = 1000): AppState {
  let cur = state;
  let guard = 0;
  while (cur.session && !cur.session.finished && guard < 500) {
    guard += 1;
    const item = cur.session.items[cur.session.index];
    const q = bankQuestion(item.quizId)!;
    const display = item.order.indexOf(q.answer);
    const t = new Date(NOW.getTime() + offsetMs + guard * 100);
    cur = applyPick(cur, mode === 'mock' ? 0 : display, t);
    if (mode === 'mock') {
      // Change the mock pick to the correct answer before advancing.
      cur = applyPick(cur, display, new Date(t.getTime() + 20));
    }
    cur = advanceSession(cur, new Date(t.getTime() + 50)).state;
  }
  return cur;
}

describe('exam quiz helpers', () => {
  test('filters past-exam questions by year and subject', () => {
    expect(filterExamQuestions({}).length).toBe(2923);
    expect(filterExamQuestions({ years: [115], subjects: ['natural'] }).length).toBe(50);
    expect(filterExamQuestions({ years: [115], subjects: ['social'] }).length).toBe(54);
    expect(filterExamQuestions({ years: [115], subjects: ['chinese'] }).length).toBe(42);
    expect(filterExamQuestions({ years: [115, 114], subjects: ['math'] }).length).toBe(50);
    // Unknown subject filter yields an empty pool (not a crash).
    expect(filterExamQuestions({ years: [115], subjects: ['history'] }).length).toBe(0);

    // Always original paper order: year desc → subject order → question number.
    expect(filterExamQuestions({ years: [115], subjects: ['natural'] }).map((q) => q.no)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
    const mixedScope = filterExamQuestions({ years: [115, 114], subjects: ['chinese', 'social'] });
    const social115 = mixedScope.filter((q) => q.year === 115 && q.subject === 'social').map((q) => q.no);
    expect(social115).toEqual([...social115].sort((a, b) => a - b));
    expect(mixedScope[0].id).toBe('115-chinese-1');
    expect(mixedScope[mixedScope.length - 1].year).toBe(114);
    expect(mixedScope.findIndex((q) => q.year === 114 && q.subject === 'chinese')).toBeGreaterThan(
      mixedScope.findIndex((q) => q.year === 115 && q.subject === 'social'),
    );
    expect(mixedScope.findIndex((q) => q.year === 114 && q.subject === 'chinese')).toBeLessThan(
      mixedScope.findIndex((q) => q.year === 114 && q.subject === 'social'),
    );
  });

  test('exam filter labels', () => {
    expect(examFilterLabel([], [])).toBe('全部年度・全科目');
    expect(examFilterLabel([115], ['natural'])).toBe('115 年會考・自然');
    expect(examFilterLabel([115], ['chinese', 'english'])).toBe('115 年會考・2 科');
    expect(examFilterLabel([115, 114], ['social'])).toBe('2 個年度・社會');
  });

  test('standalone exam quiz params and session keep original A–D order', () => {
    const params = buildExamQuizParams({
      mode: 'practice',
      years: [115],
      subjects: ['social'],
      count: 10,
    })!;
    expect(params.count).toBe(10);
    expect(params.explicitIds?.length).toBe(54);
    expect(params.label).toBe('115 年會考・社會');
    expect(params.retrySpec).toEqual({
      kind: 'exam',
      years: [115],
      subjects: ['social'],
      count: 10,
    });

    const session = createSession(base(), { ...params, now: NOW, rng: seeded(1) })!;
    expect(session.items.length).toBe(10);
    expect(session.retrySpec).toEqual(params.retrySpec);
    expect(new Set(session.items.map((it) => it.quizId)).size).toBe(10);
    for (const it of session.items) {
      expect(isExamQuestionId(it.quizId)).toBe(true);
      expect(it.order).toEqual([0, 1, 2, 3]);
      expect(bankQuestion(it.quizId)).toBeDefined();
    }

    // "全部" count: 0 means every question in the filtered pool, in original paper order.
    const naturalPool = filterExamQuestions({ years: [115], subjects: ['natural'] });
    const all = buildExamQuizParams({ mode: 'mock', years: [115], subjects: ['natural'], count: 0 })!;
    expect(all.count).toBe(50);
    expect(all.preserveOrder).toBe(true);
    expect(all.explicitIds).toEqual(naturalPool.map((q) => q.id));
    expect(all.retrySpec).toEqual({ kind: 'exam', years: [115], subjects: ['natural'], count: 0 });
    const allSession = createSession(base(), { ...all, now: NOW, rng: seeded(7) })!;
    expect(allSession.count).toBe(50);
    expect(allSession.items.map((it) => it.quizId)).toEqual(naturalPool.map((q) => q.id));
    expect(allSession.items[0].quizId).toBe('115-natural-1');
    expect(allSession.items[49].quizId).toBe('115-natural-50');
    expect(allSession.items.every((it) => it.order.join() === '0,1,2,3')).toBe(true);
    // A count that covers the whole pool also means 全部 (e.g. 30 題 on a 25-question paper).
    const mathAll = buildExamQuizParams({ mode: 'practice', years: [115], subjects: ['math'], count: 30 })!;
    expect(mathAll.count).toBe(25);
    expect(mathAll.preserveOrder).toBe(true);
    const mathSession = createSession(base(), { ...mathAll, now: NOW, rng: seeded(7) })!;
    expect(mathSession.items.map((it) => it.quizId)).toEqual(
      filterExamQuestions({ years: [115], subjects: ['math'] }).map((q) => q.id),
    );

    // Full scope (全部年度・全科目) also keeps the bank's original order.
    const everything = buildExamQuizParams({
      mode: 'practice',
      years: EXAM_YEARS.slice(),
      subjects: EXAM_FILTER_SUBJECTS.slice(),
      count: 0,
    })!;
    expect(everything.count).toBe(2923);
    expect(everything.preserveOrder).toBe(true);
    const everythingSession = createSession(base(), { ...everything, now: NOW, rng: seeded(8) })!;
    expect(everythingSession.items.length).toBe(2923);
    expect(everythingSession.items.map((it) => it.quizId)).toEqual(
      filterExamQuestions({}).map((q) => q.id),
    );
    expect(everythingSession.items[0].quizId).toBe('115-chinese-1');
    expect(everythingSession.items[everythingSession.items.length - 1].quizId).toBe('103-natural-54');

    // Other counts still draw a random sample.
    expect(params.preserveOrder).toBe(false);
    expect(session.items.map((it) => it.quizId)).not.toEqual(
      filterExamQuestions({ years: [115], subjects: ['social'] }).slice(0, 10).map((q) => q.id),
    );

    // No matching questions -> null.
    expect(buildExamQuizParams({ mode: 'practice', years: [115], subjects: ['history'], count: 10 })).toBeNull();
  });

  test('retrying an 全部 exam drill keeps the original question order', () => {
    const all = buildExamQuizParams({ mode: 'practice', years: [115], subjects: ['natural'], count: 0 })!;
    const pool = filterExamQuestions({ years: [115], subjects: ['natural'] });
    let state: AppState = {
      ...base(),
      session: createSession(base(), { ...all, now: NOW, rng: seeded(9) })!,
    };
    state = finishByAnswering(state, 'practice', 1000);
    const rec = state.history[0];
    expect(rec.total).toBe(50);
    expect(rec.retrySpec).toEqual({ kind: 'exam', years: [115], subjects: ['natural'], count: 0 });
    const retry = retryParamsForRecord(rec)!;
    expect(retry.preserveOrder).toBe(true);
    expect(retry.count).toBe(50);
    const retrySession = createSession(base(), { ...retry, now: NOW, rng: seeded(10) })!;
    expect(retrySession.items.map((it) => it.quizId)).toEqual(pool.map((q) => q.id));
  });

  test('past-exam bank adapter maps chapter subject and metadata', () => {
    expect(Object.keys(chapterMap).length).toBe(222);
    const q = examQuestionMap['115-natural-37'];
    const bank = bankQuestion(q.id)!;
    expect(isExamQuestionId(q.id)).toBe(true);
    expect(isExamQuestionId('chinese-7-1-1-q1')).toBe(false);
    expect(bank.id).toBe(q.id);
    expect(bank.chapterId).toBe(q.chapterId);
    expect(bank.subjectId).toBe(chapterMap[q.chapterId].subjectId);
    expect(subjectMap[bank.subjectId]).toBeDefined();
    expect(bank.q).toBe(q.stem);
    expect(bank.options).toEqual(q.options);
    expect(bank.answer).toBe(q.answer);
    expect(bank.explain).toBe(q.explain);
    expect(bankQuestion('does-not-exist')).toBeUndefined();
    // Picture-option exam questions still have four selectable slots.
    const pic = bankQuestion('115-chinese-3')!;
    expect(pic.options.length).toBe(4);
    expect(examQuestionMap['115-chinese-3'].optionsFromImage).toBe(true);
  });

  test('practice mode records correct/wrong exam answers in qstats and wrongbook', () => {
    const pic = examQuestionMap['115-chinese-3']; // answer D (3), picture options
    let state: AppState = {
      ...base(),
      session: createSession(base(), {
        mode: 'practice',
        explicitIds: [pic.id],
        count: 1,
        label: '115 年會考・國文',
        now: NOW,
        rng: seeded(2),
      })!,
    };
    state = applyPick(state, 3, new Date(NOW.getTime() + 1000));
    expect(state.session!.items[0].correct).toBe(true);
    expect(state.qstats[pic.id]).toEqual({ ok: true, right: 1, wrong: 0 });
    expect(state.wrong[pic.id]).toBeUndefined();
    expect(state.daily.answered).toBe(1);

    const wrongQ = examQuestionMap['115-natural-37']; // answer B (1)
    let wrongState: AppState = {
      ...base(),
      session: createSession(base(), {
        mode: 'practice',
        explicitIds: [wrongQ.id],
        count: 1,
        label: '115 年會考・自然',
        now: NOW,
        rng: seeded(3),
      })!,
    };
    wrongState = applyPick(wrongState, 0, new Date(NOW.getTime() + 1000)); // choose A
    expect(wrongState.session!.items[0].correct).toBe(false);
    expect(wrongState.wrong[wrongQ.id]).toMatchObject({ wrongCount: 1, chosen: 0 });
    expect(sortedWrongIds(wrongState)).toEqual([wrongQ.id]);

    // A later correct answer removes it from the wrongbook and counts as fixed.
    let fixed = recordAnswerIn(
      withDaily({ ...wrongState, session: null }, new Date(NOW.getTime() + 2000)),
      wrongQ.id,
      1,
      true,
      new Date(NOW.getTime() + 2000),
    );
    expect(fixed.wrong[wrongQ.id]).toBeUndefined();
    expect(fixed.qstats[wrongQ.id]).toEqual({ ok: true, right: 1, wrong: 1 });
    expect(fixed.daily.fixed).toBe(1);
    expect(fixed.daily.answered).toBe(2);
  });

  test('mock mode defers exam answers until submit and keeps retrySpec in history', () => {
    const params = buildExamQuizParams({ mode: 'mock', years: [115], subjects: ['natural'], count: 10 })!;
    let state: AppState = {
      ...base(),
      session: createSession(base(), { ...params, now: NOW, rng: seeded(4) })!,
    };
    const first = state.session!.items[0];
    const firstQ = bankQuestion(first.quizId)!;
    const firstCorrect = first.order.indexOf(firstQ.answer);
    state = applyPick(state, firstCorrect, new Date(NOW.getTime() + 1000));
    expect(state.session!.items[0].recorded).toBe(false);
    expect(state.wrong).toEqual({});
    expect(state.qstats).toEqual({});
    // Change pick before advancing in mock mode.
    state = applyPick(state, (firstCorrect + 1) % 4, new Date(NOW.getTime() + 1200));
    expect(state.session!.items[0].chosen).toBe(first.order[(firstCorrect + 1) % 4]);
    state = applyPick(state, firstCorrect, new Date(NOW.getTime() + 1400));
    state = advanceSession(state, new Date(NOW.getTime() + 1500)).state;
    state = finishByAnswering(state, 'mock', 2000);
    expect(state.session!.finished).toBe(true);
    expect(state.history.length).toBe(1);
    const rec = state.history[0];
    expect(rec.total).toBe(10);
    expect(rec.correct).toBe(10);
    expect(rec.mode).toBe('mock');
    expect(rec.scopeLabel).toBe('115 年會考・自然');
    expect(rec.retrySpec).toEqual({ kind: 'exam', years: [115], subjects: ['natural'], count: 10 });

    const retry = retryParamsForRecord(rec)!;
    expect(retry.mode).toBe('mock');
    expect(retry.count).toBe(10);
    expect(retry.label).toBe('115 年會考・自然');
    expect(retry.explicitIds?.length).toBe(50);
    expect(retry.retrySpec).toEqual(rec.retrySpec);
  });

  test('chapter exam count choices', () => {
    expect(chapterExamCountChoices(0)).toEqual([]);
    expect(chapterExamCountChoices(3)).toEqual([{ value: 3, label: '全部（3 題）' }]);
    expect(chapterExamCountChoices(5)).toEqual([{ value: 5, label: '全部（5 題）' }]);
    expect(chapterExamCountChoices(7)).toEqual([
      { value: 5, label: '5 題' },
      { value: 7, label: '全部（7 題）' },
    ]);
    expect(chapterExamCountChoices(12)).toEqual([
      { value: 5, label: '5 題' },
      { value: 10, label: '10 題' },
      { value: 12, label: '全部（12 題）' },
    ]);
    expect(chapterExamCountChoices(25)).toEqual([
      { value: 5, label: '5 題' },
      { value: 10, label: '10 題' },
      { value: 20, label: '20 題' },
      { value: 25, label: '全部（25 題）' },
    ]);
  });

  test('chapter quiz can include past-exam questions and retry rebuilds the same mix', () => {
    const ch = chapterMap['chinese-7-1-1'];
    expect(examByChapter[ch.id].length).toBe(5);
    const curatedIds = ch.quiz.map((q) => q.id);

    const params0 = buildChapterQuizParams(ch, 0);
    expect(params0.count).toBe(4);
    expect(params0.explicitIds).toEqual(curatedIds);
    expect(params0.label).toBe('國語文・七上・記敘文閱讀：人、事、景的細節');
    expect(params0.retrySpec).toEqual({ kind: 'chapter', chapterId: ch.id, examCount: 0 });

    const params5 = buildChapterQuizParams(ch, 5);
    expect(params5.count).toBe(9);
    expect(params5.label).toBe('國語文・七上・記敘文閱讀：人、事、景的細節（含歷屆）');
    expect(params5.retrySpec).toEqual({ kind: 'chapter', chapterId: ch.id, examCount: 5 });
    const ids = params5.explicitIds!;
    expect(ids.length).toBe(9);
    expect(new Set(ids).size).toBe(9);
    expect(ids.slice(0, 4)).toEqual(curatedIds);
    const examIds = ids.slice(4);
    expect(examIds.every((id) => isExamQuestionId(id))).toBe(true);
    expect(examIds.every((id) => chapterMap[ch.id] && examQuestionMap[id].chapterId === ch.id)).toBe(true);

    // Session: curated items keep shuffled order, exam items keep original order.
    const session = createSession(base(), { ...params5, now: NOW, rng: seeded(5) })!;
    expect(session.items.length).toBe(9);
    expect(session.retrySpec).toEqual({ kind: 'chapter', chapterId: ch.id, examCount: 5 });
    for (const it of session.items) {
      if (isExamQuestionId(it.quizId)) expect(it.order).toEqual([0, 1, 2, 3]);
      else expect(it.order.slice().sort()).toEqual([0, 1, 2, 3]);
    }

    let state: AppState = { ...base(), session };
    state = finishByAnswering(state, 'practice');
    expect(state.session!.finished).toBe(true);
    const rec = state.history[0];
    expect(rec.total).toBe(9);
    expect(rec.correct).toBe(9);
    expect(rec.scopeLabel).toBe('國語文・七上・記敘文閱讀：人、事、景的細節（含歷屆）');
    expect(rec.retrySpec).toEqual({ kind: 'chapter', chapterId: ch.id, examCount: 5 });

    const retry = retryParamsForRecord(rec)!;
    expect(retry.count).toBe(9);
    expect(retry.label).toBe(rec.scopeLabel);
    expect(retry.explicitIds?.length).toBe(9);
    expect(retry.explicitIds!.slice(0, 4)).toEqual(curatedIds);
    expect(retry.explicitIds!.slice(4).every((id) => isExamQuestionId(id))).toBe(true);
    expect(retry.retrySpec).toEqual({ kind: 'chapter', chapterId: ch.id, examCount: 5 });

    // Curated chapter questions stay limited to the chapter's own 4 questions.
    expect(ch.quiz.map((q) => q.id)).toEqual(curatedIds);
  });

  test('retryParamsForRecord tolerates legacy records and missing chapters', () => {
    const rec = {
      id: 'r1',
      ts: NOW.getTime(),
      mode: 'practice',
      scopeLabel: '舊紀錄',
      total: 4,
      correct: 4,
      durationSec: 30,
      vols: [],
      subjectIds: [],
      count: 4,
      wrong: [],
    } satisfies HistoryRecord;
    expect(retryParamsForRecord(rec)).toBeNull();
    expect(
      retryParamsForRecord({
        ...rec,
        retrySpec: { kind: 'chapter', chapterId: 'not-a-chapter', examCount: 5 },
      }),
    ).toBeNull();
  });

  test('exam wrongbook entries clear when answered correctly in a later chapter+mock quiz', () => {
    const wrongQ = examQuestionMap['105-social-51']; // answer D (3)
    let state = recordAnswerIn(base(), wrongQ.id, 0, false, NOW);
    expect(sortedWrongIds(state)).toEqual([wrongQ.id]);
    const params = buildExamQuizParams({ mode: 'practice', years: [105], subjects: ['social'], count: 0 })!;
    // Explicitly focus on the wrong question for this verification.
    const one: AppState = {
      ...state,
      session: createSession(state, { mode: 'mock', explicitIds: [wrongQ.id], count: 1, label: '錯題', now: NOW, rng: seeded(6) })!,
    };
    state = finishByAnswering(one, 'mock');
    expect(state.wrong[wrongQ.id]).toBeUndefined();
    expect(state.qstats[wrongQ.id]).toMatchObject({ right: 1, wrong: 1 });
    expect(params.explicitIds?.length).toBe(63);
  });
});
