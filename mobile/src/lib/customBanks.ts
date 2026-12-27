/**
 * Device-local custom question banks (decks) and per-bank quiz progress.
 * Bank names are stored on custom questions (`CustomQuestion.bank`); banks are
 * derived from active questions — no upload/cloud step is needed to group them.
 */
import {
  CUSTOM_BANK_NAME_MAX,
  customQuizId,
  type CustomQuestion,
  type QStat,
} from './core';

export const BANK_FILTER_ALL = '__all__';
export const BANK_FILTER_UNCLASSIFIED = '__unclassified__';
export const BANK_FILTER_PREFIX = 'bank:';

export function cleanBankName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, CUSTOM_BANK_NAME_MAX);
}

export function customQuestionBank(q: Pick<CustomQuestion, 'bank'> | null | undefined): string {
  return cleanBankName(q?.bank);
}

/** Encode a bank name into a filter value safe from sentinel collisions. */
export function bankFilterValue(name: string): string {
  const clean = cleanBankName(name);
  return clean ? `${BANK_FILTER_PREFIX}${clean}` : BANK_FILTER_UNCLASSIFIED;
}

export function bankNameFromFilter(value: string): string {
  return value.startsWith(BANK_FILTER_PREFIX) ? value.slice(BANK_FILTER_PREFIX.length) : '';
}

export function matchesBankFilter(q: Pick<CustomQuestion, 'bank'>, filter: string): boolean {
  if (filter === BANK_FILTER_ALL) return true;
  return bankFilterValue(customQuestionBank(q)) === filter;
}

export type CustomBankOption = {
  key: string;
  name: string;
  label: string;
  count: number;
};

/** Unique banks present in `questions` (unclassified sorted last). */
export function listCustomBanks(questions: readonly Pick<CustomQuestion, 'bank'>[]): CustomBankOption[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const name = customQuestionBank(q);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({
      key: bankFilterValue(name),
      name,
      label: name || '未分類',
      count,
    }))
    .sort((a, b) => {
      if (!a.name) return 1;
      if (!b.name) return -1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
}

export type CustomBankProgress = {
  total: number;
  answered: number;
  correct: number;
  accuracy: number;
  /** Bar percentage: latest-correct questions / total (0–100). */
  progress: number;
};

/**
 * Progress for a set of custom questions. A question counts as answered once
 * it appears in `qstats`; it counts as correct when the latest attempt is
 * correct (`qstats[id].ok`). Thus answering everything with 80% latest-answer
 * accuracy fills the bar to 80%, while all correct fills it to 100%.
 */
export function customBankProgress(
  questions: readonly Pick<CustomQuestion, 'id'>[],
  qstats: Record<string, QStat> | null | undefined,
): CustomBankProgress {
  const total = questions.length;
  let answered = 0;
  let correct = 0;
  for (const q of questions) {
    const stat = qstats?.[customQuizId(q.id)];
    if (!stat) continue;
    answered += 1;
    if (stat.ok === true) correct += 1;
  }
  return {
    total,
    answered,
    correct,
    accuracy: answered ? Math.round((correct / answered) * 100) : 0,
    progress: total ? Math.round((correct / total) * 100) : 0,
  };
}
