import { describe, expect, test } from 'bun:test';

import {
  activeCustomQuestions,
  addCustomQuestionsIn,
  advanceSession,
  applyPick,
  bankQuestion,
  chapterMap,
  createSession,
  customQuizId,
  defaultState,
  deleteCustomQuestionIn,
  isExamQuestionId,
  mergeLoadedState,
  normalizeCustomQuestions,
  recordAnswerIn,
  saveCustomQuestionIn,
  setCustomQuestionRuntime,
  sortedWrongIds,
  validateCustomQuestionInput,
  withDaily,
  type AppState,
  type CustomQuestionInput,
  type HistoryRecord,
} from './core';
import { buildChapterQuizParams, retryParamsForRecord } from './examQuiz';

const NOW = new Date(2026, 11, 25, 10, 0, 0);

function base(): AppState {
  return withDaily(defaultState(), NOW);
}

const validInput: CustomQuestionInput = {
  id: 'q1',
  subjectId: 'math',
  topic: '七上 一元一次方程式',
  question: '解方程式 2x + 3 = 11，x 是多少？',
  options: ['2', '3', '4', '5'],
  answer: 2,
  explanation: '2x = 8，所以 x = 4。',
};

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('custom question bank', () => {
  test('default and legacy state include an empty custom question list', () => {
    expect(defaultState().customQuestions).toEqual([]);
    expect(mergeLoadedState({ studied: {} }).customQuestions).toEqual([]);
  });

  test('input validation reports the first problem', () => {
    expect(validateCustomQuestionInput(validInput)).toBeNull();
    expect(validateCustomQuestionInput({ ...validInput, subjectId: 'nope' })).toBe('請選擇科目');
    expect(validateCustomQuestionInput({ ...validInput, question: '   ' })).toBe('請輸入題目');
    expect(validateCustomQuestionInput({ ...validInput, options: ['a', 'b', '', 'd'] })).toBe('請完整填寫四個選項');
    expect(validateCustomQuestionInput({ ...validInput, options: ['a', 'b', 'c'] })).toBe('請完整填寫四個選項');
    expect(validateCustomQuestionInput({ ...validInput, answer: 4 })).toBe('請選擇正確答案');
    expect(validateCustomQuestionInput({ ...validInput, answer: -1 })).toBe('請選擇正確答案');
  });

  test('custom question figures validate, save, normalize and pass to quiz questions', () => {
    const figure = {
      kind: 'diagram' as const,
      width: 320,
      height: 200,
      alt: '三角形 ABC 與高 AD',
      caption: '圖(一)',
      elements: [
        { type: 'polyline' as const, points: [{ x: 60, y: 160 }, { x: 240, y: 160 }, { x: 150, y: 40 }], closed: true, stroke: 'ink' as const },
        { type: 'text' as const, x: 150, y: 30, text: 'A' },
      ],
    };
    expect(validateCustomQuestionInput({ ...validInput, figure })).toBeNull();
    expect(
      validateCustomQuestionInput({ ...validInput, figure: { kind: 'diagram', elements: [] } as never }),
    ).toBe('題目附圖格式不正確');

    let s = saveCustomQuestionIn(base(), { ...validInput, figure, source: 'ai', model: 'm' }, NOW);
    expect(s.customQuestions[0].figure).toMatchObject({ kind: 'diagram', alt: '三角形 ABC 與高 AD' });

    // Editing text later keeps the existing diagram when no new figure is supplied.
    s = saveCustomQuestionIn(
      s,
      { id: 'q1', subjectId: 'math', question: '修改後的題幹', options: ['1', '2', '3', '4'], answer: 1 },
      new Date(NOW.getTime() + 1000),
    );
    expect(s.customQuestions[0].question).toBe('修改後的題幹');
    expect(s.customQuestions[0].figure?.caption).toBe('圖(一)');
    expect(s.customQuestions[0].figure?.elements).toHaveLength(2);

    const loaded = normalizeCustomQuestions(JSON.parse(JSON.stringify(s.customQuestions)));
    expect(loaded[0].figure?.alt).toBe('三角形 ABC 與高 AD');
    expect(bankQuestion(customQuizId('q1'), s)?.figure?.caption).toBe('圖(一)');

    // Malformed stored figures are safely dropped without losing the question.
    const malformed = normalizeCustomQuestions([
      { ...s.customQuestions[0], figure: { kind: 'diagram', elements: [{ type: 'script' }] } },
    ]);
    expect(malformed[0].question).toBe('修改後的題幹');
    expect(malformed[0].figure).toBeUndefined();
  });

  test('saveCustomQuestionIn creates, generates ids, edits and preserves metadata', () => {
    const s0 = base();
    const s1 = saveCustomQuestionIn(s0, { ...validInput, question: '  化簡 1+1  ', options: ['1', '2', '3', '4'] }, NOW);
    expect(s0.customQuestions).toHaveLength(0);
    expect(s1.customQuestions).toHaveLength(1);
    expect(s1.customQuestions[0]).toEqual({
      id: 'q1',
      subjectId: 'math',
      topic: '七上 一元一次方程式',
      bank: '',
      question: '化簡 1+1',
      options: ['1', '2', '3', '4'],
      answer: 2,
      explanation: '2x = 8，所以 x = 4。',
      source: 'manual',
      model: '',
      createdAt: NOW.getTime(),
      updatedAt: NOW.getTime(),
    });
    expect(activeCustomQuestions(s1.customQuestions)).toHaveLength(1);

    // Edit: id/createdAt/source preserved, updatedAt bumps monotonically.
    const later = new Date(NOW.getTime() + 5000);
    const s2 = saveCustomQuestionIn(
      s1,
      { id: 'q1', subjectId: 'english', topic: '', question: 'New stem', options: ['A', 'B', 'C', 'D'], answer: 1, explanation: '' },
      later,
    );
    expect(s2.customQuestions[0]).toMatchObject({
      id: 'q1',
      subjectId: 'english',
      question: 'New stem',
      answer: 1,
      createdAt: NOW.getTime(),
      updatedAt: later.getTime(),
      source: 'manual',
    });

    // Edit again in the same millisecond still bumps updatedAt.
    const s3 = saveCustomQuestionIn(
      s2,
      { id: 'q1', subjectId: 'english', question: 'Newer stem', options: ['A', 'B', 'C', 'D'], answer: 1 },
      later,
    );
    expect(s3.customQuestions[0].updatedAt).toBe(later.getTime() + 1);

    // Generated id for new questions; invalid input is ignored without changes.
    const generated = saveCustomQuestionIn(s0, { ...validInput, id: undefined }, NOW);
    expect(generated.customQuestions).toHaveLength(1);
    expect(generated.customQuestions[0].id).toMatch(/^cq/);
    expect(saveCustomQuestionIn(s1, { ...validInput, id: 'q1', answer: 9 }, NOW)).toBe(s1);
    expect(saveCustomQuestionIn(s1, { ...validInput, id: 'q1', subjectId: 'unknown' }, NOW)).toBe(s1);
  });

  test('addCustomQuestionsIn adds valid AI questions in a batch and skips invalid ones', () => {
    const ai1: CustomQuestionInput = { ...validInput, id: undefined, source: 'ai', model: 'test-model' };
    const ai2: CustomQuestionInput = {
      ...validInput,
      id: undefined,
      question: '第二題',
      source: 'ai',
      model: 'test-model',
    };
    const bad: CustomQuestionInput = { ...validInput, id: undefined, options: ['only one'], question: '壞題目' };
    const next = addCustomQuestionsIn(base(), [ai1, bad, ai2], NOW);
    expect(next.customQuestions).toHaveLength(2);
    expect(next.customQuestions.every((q) => q.source === 'ai' && q.model === 'test-model')).toBe(true);
    expect(new Set(next.customQuestions.map((q) => q.id)).size).toBe(2);
    expect(next.customQuestions.map((q) => q.question).sort()).toEqual(['第二題', '解方程式 2x + 3 = 11，x 是多少？'].sort());
    // Same-millisecond batch still gets unique ids and a stable order.
    expect(new Set(next.customQuestions.map((q) => q.id)).size).toBe(2);
    expect(addCustomQuestionsIn(base(), [], NOW)).toEqual(base());
  });

  test('deleteCustomQuestionIn soft-deletes; active list hides it; re-saving revives', () => {
    let s = saveCustomQuestionIn(base(), validInput, NOW);
    s = saveCustomQuestionIn(s, { ...validInput, id: 'q2', question: '第二題' }, NOW);
    expect(activeCustomQuestions(s.customQuestions)).toHaveLength(2);
    const deleted = deleteCustomQuestionIn(s, 'q1', new Date(NOW.getTime() + 1000));
    expect(activeCustomQuestions(deleted.customQuestions).map((q) => q.id)).toEqual(['q2']);
    const removed = deleted.customQuestions.find((q) => q.id === 'q1');
    expect(removed?.deleted).toBe(true);
    expect(removed?.updatedAt).toBe(NOW.getTime() + 1000);
    expect(deleted.customQuestions).toHaveLength(2);
    expect(deleteCustomQuestionIn(deleted, 'q1', NOW)).toBe(deleted);
    expect(deleteCustomQuestionIn(deleted, 'missing', NOW)).toBe(deleted);

    const revived = saveCustomQuestionIn(deleted, { ...validInput, question: '復活題' }, NOW);
    expect(revived.customQuestions.find((q) => q.id === 'q1')?.deleted).toBeUndefined();
    expect(activeCustomQuestions(revived.customQuestions)).toHaveLength(2);
  });

  test('normalizeCustomQuestions drops malformed entries and keeps newest duplicate', () => {
    expect(normalizeCustomQuestions(null)).toEqual([]);
    const list = normalizeCustomQuestions([
      { ...validInput, createdAt: 10, updatedAt: 10, source: 'manual' },
      { ...validInput, question: '較新版本', createdAt: 10, updatedAt: 20, source: 'manual' },
      { ...validInput, id: 'q3', createdAt: 30, updatedAt: 30, source: 'ai', model: 'm' },
      { ...validInput, id: 'q4', options: ['a', 'b'] },
      { ...validInput, id: 'q5', subjectId: 'bad' },
      { ...validInput, id: 'q6', answer: 7 },
      'oops',
      null,
    ]);
    expect(list.map((q) => q.id)).toEqual(['q3', 'q1']);
    expect(list.find((q) => q.id === 'q1')?.question).toBe('較新版本');
    expect(list.find((q) => q.id === 'q3')).toMatchObject({ source: 'ai', model: 'm', topic: '七上 一元一次方程式' });
    // Negative/missing timestamps are clamped to safe positive values.
    const fallback = normalizeCustomQuestions([{ ...validInput, id: 'q7', createdAt: -5, updatedAt: 0 }]);
    expect(fallback[0].createdAt).toBe(1);
    expect(fallback[0].updatedAt).toBe(1);
  });

  test('bankQuestion resolves custom questions through state or runtime registry', () => {
    let s = saveCustomQuestionIn(base(), validInput, NOW);
    s = saveCustomQuestionIn(s, { ...validInput, id: 'q2', source: 'ai', model: 'm', question: 'AI 題' }, NOW);
    setCustomQuestionRuntime([]);
    expect(bankQuestion(customQuizId('q1'))).toBeUndefined();
    expect(bankQuestion(customQuizId('q1'), s)).toEqual({
      id: 'custom-q1',
      chapterId: '',
      subjectId: 'math',
      qi: 0,
      q: validInput.question,
      options: validInput.options,
      answer: 2,
      explain: validInput.explanation,
    });
    setCustomQuestionRuntime(s.customQuestions);
    expect(bankQuestion(customQuizId('q2'))?.q).toBe('AI 題');
    expect(bankQuestion(customQuizId('missing'), s)).toBeUndefined();
    expect(isExamQuestionId(customQuizId('q1'))).toBe(false);
    // Soft-deleted questions disappear from both lookup paths.
    const deleted = deleteCustomQuestionIn(s, 'q1', NOW);
    setCustomQuestionRuntime(deleted.customQuestions);
    expect(bankQuestion(customQuizId('q1'))).toBeUndefined();
    expect(bankQuestion(customQuizId('q1'), deleted)).toBeUndefined();
  });

  test('custom questions work with practice sessions, wrongbook, retry and completion', () => {
    let s = base();
    s = saveCustomQuestionIn(s, validInput, NOW);
    s = saveCustomQuestionIn(s, { ...validInput, id: 'q2', question: '第二題：3x = 9，x = ?', options: ['1', '2', '3', '4'], answer: 2 }, NOW);
    setCustomQuestionRuntime(s.customQuestions);
    const ids = [customQuizId('q1'), customQuizId('q2')];
    const session = createSession(s, {
      mode: 'practice',
      vols: [],
      subjectIds: [],
      count: 2,
      explicitIds: ids,
      label: '我的題庫・2 題',
      retrySpec: { kind: 'custom', questionIds: ids },
      now: NOW,
      rng: seeded(7),
    });
    expect(session).not.toBeNull();
    s = { ...s, session };
    const first = s.session!.items[0];
    const q1 = bankQuestion(first.quizId, s)!;
    // Answer the first question incorrectly.
    const wrongDisplay = (first.order.indexOf(q1.answer) + 1) % 4;
    s = applyPick(s, wrongDisplay, NOW);
    expect(s.wrong[first.quizId]?.wrongCount).toBe(1);
    expect(s.qstats[first.quizId]).toMatchObject({ ok: false, wrong: 1, right: 0 });
    expect(s.daily.answered).toBe(1);
    let adv = advanceSession(s, NOW);
    expect(adv.recordId).toBeNull();
    s = adv.state;
    expect(s.session!.index).toBe(1);

    const second = s.session!.items[1];
    const q2 = bankQuestion(second.quizId, s)!;
    s = applyPick(s, second.order.indexOf(q2.answer), NOW);
    expect(s.qstats[second.quizId]).toMatchObject({ ok: true, right: 1, wrong: 0 });
    adv = advanceSession(s, NOW);
    expect(adv.recordId).not.toBeNull();
    s = adv.state;
    expect(s.session!.finished).toBe(true);
    const rec = s.history[0];
    expect(rec).toMatchObject({
      mode: 'practice',
      scopeLabel: '我的題庫・2 題',
      total: 2,
      correct: 1,
      retrySpec: { kind: 'custom', questionIds: ids },
    });
    expect(sortedWrongIds(s)).toEqual([first.quizId]);

    // Retry rebuilds the same custom scope.
    expect(retryParamsForRecord(rec)).toMatchObject({
      mode: 'practice',
      count: 2,
      explicitIds: ids,
      label: '我的題庫・2 題',
      retrySpec: { kind: 'custom', questionIds: ids },
    });

    // Correcting the wrong question removes it from the wrongbook and bumps fixed.
    const fixedBefore = s.daily.fixed;
    s = recordAnswerIn(s, first.quizId, q1.answer, true, new Date(NOW.getTime() + 1000));
    expect(s.wrong[first.quizId]).toBeUndefined();
    expect(sortedWrongIds(s)).toEqual([]);
    expect(s.daily.fixed).toBe(fixedBefore + 1);

    // Deleting one question leaves a smaller playable retry; deleting all makes it unplayable.
    const oneDeleted = deleteCustomQuestionIn(s, 'q1', new Date(NOW.getTime() + 2000));
    setCustomQuestionRuntime(oneDeleted.customQuestions);
    expect(retryParamsForRecord(rec)).toMatchObject({
      explicitIds: [customQuizId('q2')],
      label: '我的題庫・1 題',
      retrySpec: { kind: 'custom', questionIds: [customQuizId('q2')] },
    });
    const allDeleted = deleteCustomQuestionIn(oneDeleted, 'q2', new Date(NOW.getTime() + 3000));
    setCustomQuestionRuntime(allDeleted.customQuestions);
    expect(retryParamsForRecord(rec)).toBeNull();
  });

  test('chapter quiz includes active same-subject custom questions and retry keeps them', () => {
    let s = base();
    s = saveCustomQuestionIn(s, { ...validInput, id: 'mq1', subjectId: 'math' }, NOW);
    s = saveCustomQuestionIn(
      s,
      { ...validInput, id: 'mq2', subjectId: 'math', question: '若 3x = 12，則 x = ?', options: ['2', '3', '4', '6'], answer: 2 },
      new Date(NOW.getTime() + 10),
    );
    s = saveCustomQuestionIn(s, { ...validInput, id: 'eng1', subjectId: 'english' }, new Date(NOW.getTime() + 20));
    s = deleteCustomQuestionIn(s, 'mq2', new Date(NOW.getTime() + 30));
    s = saveCustomQuestionIn(s, { ...validInput, id: 'ch1', subjectId: 'chinese' }, new Date(NOW.getTime() + 40));
    setCustomQuestionRuntime(s.customQuestions);

    const ch = chapterMap['math-7-1-1'];
    const mathCustomIds = activeCustomQuestions(s.customQuestions)
      .filter((q) => q.subjectId === ch.subjectId)
      .map((q) => customQuizId(q.id));
    expect(mathCustomIds).toEqual([customQuizId('mq1')]);

    const params = buildChapterQuizParams(ch, 0, 'practice', [...mathCustomIds, customQuizId('mq2')]);
    expect(params.count).toBe(5);
    expect(params.explicitIds).toEqual([...ch.quiz.map((q) => q.id), customQuizId('mq1')]);
    expect(params.label).toBe('數學・七上・數與數線（含自訂）');
    expect(params.retrySpec).toEqual({
      kind: 'chapter',
      chapterId: ch.id,
      examCount: 0,
      customIds: [customQuizId('mq1')],
    });

    const session = createSession(s, { ...params, now: NOW, rng: seeded(4) })!;
    expect(session.items.length).toBe(5);
    const customItem = session.items.find((it) => it.quizId === customQuizId('mq1'))!;
    expect(customItem.order.slice().sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);

    const rec: HistoryRecord = {
      id: 'r1',
      ts: NOW.getTime(),
      mode: 'practice',
      scopeLabel: params.label!,
      total: 5,
      correct: 5,
      durationSec: 10,
      vols: [ch.vol],
      subjectIds: [ch.subjectId],
      count: 5,
      wrong: [],
      retrySpec: params.retrySpec,
    };
    const retry = retryParamsForRecord(rec)!;
    expect(retry.count).toBe(5);
    expect(retry.explicitIds).toContain(customQuizId('mq1'));
    expect(retry.retrySpec).toEqual(params.retrySpec);

    const chZh = chapterMap['chinese-7-1-1'];
    const both = buildChapterQuizParams(chZh, 2, 'mock', [customQuizId('ch1'), customQuizId('missing')]);
    expect(both.count).toBe(7);
    expect(both.label).toBe('國語文・七上・記敘文閱讀：人、事、景的細節（含自訂、歷屆）');
    expect(both.retrySpec).toEqual({
      kind: 'chapter',
      chapterId: chZh.id,
      examCount: 2,
      customIds: [customQuizId('ch1')],
    });

    // Deleting a custom question later removes it from a retried chapter quiz.
    const afterDelete = deleteCustomQuestionIn(s, 'mq1', new Date(NOW.getTime() + 50));
    setCustomQuestionRuntime(afterDelete.customQuestions);
    const retryAfterDelete = retryParamsForRecord(rec)!;
    expect(retryAfterDelete.count).toBe(4);
    expect(retryAfterDelete.explicitIds).not.toContain(customQuizId('mq1'));
    expect(retryAfterDelete.retrySpec).toEqual({ kind: 'chapter', chapterId: ch.id, examCount: 0 });
  });
});
