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
} from './customBanks';
import {
  CUSTOM_BANK_NAME_MAX,
  customQuizId,
  defaultState,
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
  });
});
