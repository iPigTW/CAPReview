import { describe, expect, test } from 'bun:test';

import {
  BANK_FILTER_ALL,
  BANK_FILTER_UNCLASSIFIED,
  bankFilterValue,
  bankNameFromFilter,
  cleanBankName,
  customBankProgress,
  customQuestionBank,
  listCustomBanks,
  matchesBankFilter,
  normalizeOnlineBankCatalog,
  onlineBankCatalog,
} from './customBanks';
import {
  CUSTOM_BANK_NAME_MAX,
  activeCustomQuestions,
  customQuizId,
  defaultState,
  deleteCustomBankIn,
  deleteCustomQuestionIn,
  moveCustomQuestionsToBankIn,
  renameCustomBankIn,
  normalizeCustomQuestions,
  saveCustomQuestionIn,
  type CustomQuestionInput,
} from './core';

const NOW = new Date(2026, 11, 28, 10, 0, 0);

const input: CustomQuestionInput = {
  id: 'q1',
  subjectId: 'math',
  topic: '數與數線',
  question: '1 + 1 = ?',
  options: ['1', '2', '3', '4'],
  answer: 1,
  explanation: '1 + 1 = 2。',
};

describe('custom question banks', () => {
  test('bank names are normalized, encoded into filter keys and matched', () => {
    expect(cleanBankName('  讀書\n筆記  ')).toBe('讀書 筆記');
    expect(cleanBankName('未分類')).toBe('');
    expect(cleanBankName('x'.repeat(CUSTOM_BANK_NAME_MAX + 10))).toHaveLength(CUSTOM_BANK_NAME_MAX);
    expect(cleanBankName(null)).toBe('');
    expect(bankFilterValue('數學複習')).toBe('bank:數學複習');
    expect(bankFilterValue('')).toBe(BANK_FILTER_UNCLASSIFIED);
    expect(bankFilterValue(BANK_FILTER_ALL)).toBe('bank:__all__');
    expect(bankNameFromFilter('bank:數學複習')).toBe('數學複習');
    expect(bankNameFromFilter(BANK_FILTER_UNCLASSIFIED)).toBe('');
    expect(matchesBankFilter({ bank: '數學複習' }, BANK_FILTER_ALL)).toBe(true);
    expect(matchesBankFilter({ bank: '數學複習' }, bankFilterValue('數學複習'))).toBe(true);
    expect(matchesBankFilter({ bank: '' }, bankFilterValue('數學複習'))).toBe(false);
    expect(matchesBankFilter({ bank: '' }, BANK_FILTER_UNCLASSIFIED)).toBe(true);
    expect(customQuestionBank({ bank: '  英文衝刺 ' })).toBe('英文衝刺');
  });

  test('listCustomBanks counts questions per bank and puts 未分類 last', () => {
    const questions = [
      { bank: '數學複習' },
      { bank: '' },
      { bank: '英文衝刺' },
      { bank: '數學複習' },
      { bank: '  ' },
    ];
    const banks = listCustomBanks(questions);
    expect(banks).toEqual([
      { key: 'bank:數學複習', name: '數學複習', label: '數學複習', count: 2 },
      { key: 'bank:英文衝刺', name: '英文衝刺', label: '英文衝刺', count: 1 },
      { key: BANK_FILTER_UNCLASSIFIED, name: '', label: '未分類', count: 2 },
    ]);
    expect(listCustomBanks([])).toEqual([]);

    const merged = listCustomBanks(questions, ['會考衝刺', '數學複習', '未分類', '   ', '讀書\n筆記']);
    expect(merged.map((b) => [b.name, b.count])).toEqual([
      ['數學複習', 2],
      ['會考衝刺', 0],
      ['英文衝刺', 1],
      ['讀書 筆記', 0],
      ['', 2],
    ]);
    expect(merged[4].label).toBe('未分類');
    expect(merged.some((b) => b.key === BANK_FILTER_UNCLASSIFIED)).toBe(true);
  });

  test('online shared-bank titles form the shared classification catalog', () => {
    expect(
      onlineBankCatalog([
        { title: ' 數學複習 ', mine: true },
        { title: '線上分類' },
        { title: '未分類' },
        { title: '數學複習', mine: false },
      ]),
    ).toEqual({ names: ['數學複習', '線上分類'], ownedNames: ['數學複習'] });
    expect(onlineBankCatalog([])).toEqual({ names: [], ownedNames: [] });

    expect(
      normalizeOnlineBankCatalog({
        names: [' 數學複習 ', '數學複習', '', '未分類', 42],
        ownedNames: ['數學複習', '不在清單', '未分類'],
      }),
    ).toEqual({ names: ['數學複習'], ownedNames: ['數學複習'] });
    expect(normalizeOnlineBankCatalog(null)).toEqual({ names: [], ownedNames: [] });
    expect(normalizeOnlineBankCatalog({ names: 'bad', ownedNames: {} })).toEqual({ names: [], ownedNames: [] });
  });

  test('progress bar combines completion and latest-answer accuracy', () => {
    const qs = [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }];
    expect(customBankProgress(qs, {})).toEqual({ total: 3, answered: 0, correct: 0, accuracy: 0, progress: 0 });
    expect(customBankProgress([], {})).toEqual({ total: 0, answered: 0, correct: 0, accuracy: 0, progress: 0 });

    const qstats = {
      [customQuizId('q1')]: { ok: true, right: 1, wrong: 0 },
      [customQuizId('q2')]: { ok: false, right: 0, wrong: 1 },
    };
    expect(customBankProgress(qs, qstats)).toEqual({
      total: 3,
      answered: 2,
      correct: 1,
      accuracy: 50,
      progress: 33,
    });

    // Correcting q2 raises both accuracy and bar fullness.
    const corrected = {
      ...qstats,
      [customQuizId('q2')]: { ok: true, right: 1, wrong: 1 },
    };
    expect(customBankProgress(qs, corrected)).toEqual({
      total: 3,
      answered: 2,
      correct: 2,
      accuracy: 100,
      progress: 67,
    });

    // All answered correctly fills to 100%.
    const allCorrect = {
      [customQuizId('q1')]: { ok: true, right: 1, wrong: 0 },
      [customQuizId('q2')]: { ok: true, right: 1, wrong: 0 },
      [customQuizId('q3')]: { ok: true, right: 1, wrong: 0 },
    };
    expect(customBankProgress(qs, allCorrect)).toEqual({
      total: 3,
      answered: 3,
      correct: 3,
      accuracy: 100,
      progress: 100,
    });
  });

  test('custom questions save, normalize and update their bank assignment', () => {
    const base = defaultState();
    const saved = saveCustomQuestionIn(
      base,
      { ...input, bank: `  ${'長'.repeat(CUSTOM_BANK_NAME_MAX + 5)}  ` },
      NOW,
    );
    expect(saved.customQuestions[0].bank).toHaveLength(CUSTOM_BANK_NAME_MAX);
    expect(saved.customQuestions[0].bank.startsWith('長')).toBe(true);

    const named = saveCustomQuestionIn(base, { ...input, bank: ' 數學複習 ' }, NOW);
    expect(named.customQuestions[0].bank).toBe('數學複習');
    // Editing without providing `bank` preserves it; explicit '' clears it.
    const preserved = saveCustomQuestionIn(
      named,
      { ...input, question: '1 + 1 = ?（改）' },
      new Date(NOW.getTime() + 10),
    );
    expect(preserved.customQuestions[0].bank).toBe('數學複習');
    const cleared = saveCustomQuestionIn(
      preserved,
      { ...input, bank: '' },
      new Date(NOW.getTime() + 20),
    );
    expect(cleared.customQuestions[0].bank).toBe('');

    const oldData = normalizeCustomQuestions([
      { ...input, id: 'old', createdAt: 1, updatedAt: 1 },
    ]);
    expect(oldData[0].bank).toBe('');

    // 未分類 is the unclassified bucket, not a bank name.
    const unclassified = saveCustomQuestionIn(base, { ...input, bank: '未分類' }, NOW);
    expect(unclassified.customQuestions[0].bank).toBe('');
  });

  test('uploads from the unclassified bucket move those questions into the online classification name', () => {
    let state = defaultState();
    state = saveCustomQuestionIn(state, { ...input, id: 'u1' }, NOW);
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'u2', question: '2 + 2 = ?' },
      new Date(NOW.getTime() + 1),
    );
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'm1', bank: '數學複習', question: '3 + 3 = ?' },
      new Date(NOW.getTime() + 2),
    );
    state = deleteCustomQuestionIn(state, 'u2', new Date(NOW.getTime() + 3));

    const moved = moveCustomQuestionsToBankIn(state, ['u1', 'u2', 'missing'], ' AI 衝刺 ', new Date(NOW.getTime() + 10));
    const byId = Object.fromEntries(moved.customQuestions.map((q) => [q.id, q]));
    expect(byId.u1.bank).toBe('AI 衝刺');
    expect(byId.u1.updatedAt).toBeGreaterThan(state.customQuestions.find((q) => q.id === 'u1')!.updatedAt);
    expect(byId.u2.deleted).toBe(true);
    expect(byId.u2.bank).toBe('');
    expect(byId.m1.bank).toBe('數學複習');

    // Moving into 未分類 clears the bank; empty ids is a no-op.
    const cleared = moveCustomQuestionsToBankIn(moved, ['m1'], '未分類', new Date(NOW.getTime() + 20));
    expect(cleared.customQuestions.find((q) => q.id === 'm1')!.bank).toBe('');
    expect(moveCustomQuestionsToBankIn(cleared, [], 'X')).toBe(cleared);
  });

  test('renaming a bank updates its questions and leaves other buckets untouched', () => {
    let state = defaultState();
    state = saveCustomQuestionIn(state, { ...input, id: 'q1', bank: '數學複習' }, NOW);
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'q2', bank: '數學複習', question: '2 + 2 = ?' },
      new Date(NOW.getTime() + 1),
    );
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'q3', bank: 'AI 衝刺', question: '3 + 3 = ?' },
      new Date(NOW.getTime() + 2),
    );
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'q4', question: '4 + 4 = ?' },
      new Date(NOW.getTime() + 3),
    );
    state = deleteCustomQuestionIn(state, 'q2', new Date(NOW.getTime() + 4));

    expect(renameCustomBankIn(state, '數學複習', '  數學複習 ')).toBe(state);
    expect(renameCustomBankIn(state, '', '段考複習')).toBe(state);
    expect(renameCustomBankIn(state, '數學複習', '未分類')).toBe(state);

    const renamed = renameCustomBankIn(state, '數學複習', ' 段考複習 ', new Date(NOW.getTime() + 10));
    const byId = Object.fromEntries(renamed.customQuestions.map((q) => [q.id, q]));
    expect(byId.q1.bank).toBe('段考複習');
    expect(byId.q1.updatedAt).toBeGreaterThan(state.customQuestions.find((q) => q.id === 'q1')!.updatedAt);
    expect(byId.q2.deleted).toBe(true);
    expect(byId.q2.bank).toBe('數學複習');
    expect(byId.q3.bank).toBe('AI 衝刺');
    expect(byId.q4.bank).toBe('');
    expect(activeCustomQuestions(renamed.customQuestions)).toHaveLength(3);

    const merged = renameCustomBankIn(
      renamed,
      '段考複習',
      'AI 衝刺',
      new Date(NOW.getTime() + 20),
    );
    expect(activeCustomQuestions(merged.customQuestions).filter((q) => q.bank === 'AI 衝刺')).toHaveLength(2);

    const missing = renameCustomBankIn(state, '不存在的題庫', 'X');
    expect(missing).toBe(state);
  });

  test('deleting a bank keeps its questions and moves them to 未分類', () => {
    let state = defaultState();
    state = saveCustomQuestionIn(state, { ...input, id: 'q1', bank: '數學複習' }, NOW);
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'q2', bank: '數學複習', question: '2 + 2 = ?', explanation: '2 + 2 = 4。' },
      new Date(NOW.getTime() + 1),
    );
    state = saveCustomQuestionIn(
      state,
      { ...input, id: 'q3', bank: '英文衝刺', question: '3 + 3 = ?' },
      new Date(NOW.getTime() + 2),
    );
    state = deleteCustomQuestionIn(state, 'q2', new Date(NOW.getTime() + 3));

    expect(deleteCustomBankIn(state, '')).toBe(state);
    expect(deleteCustomBankIn(state, '不存在')).toBe(state);

    const cleared = deleteCustomBankIn(state, '數學複習', new Date(NOW.getTime() + 10));
    const byId = Object.fromEntries(cleared.customQuestions.map((q) => [q.id, q]));
    expect(activeCustomQuestions(cleared.customQuestions)).toHaveLength(2);
    expect(cleared.customQuestions).toHaveLength(3);
    expect(byId.q1.bank).toBe('');
    expect(byId.q1.question).toBe('1 + 1 = ?');
    expect(byId.q1.options).toEqual(input.options);
    expect(byId.q1.updatedAt).toBeGreaterThan(state.customQuestions.find((q) => q.id === 'q1')!.updatedAt);
    expect(byId.q2.deleted).toBe(true);
    expect(byId.q2.bank).toBe('數學複習');
    expect(byId.q3.bank).toBe('英文衝刺');
  });
});
