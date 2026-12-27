/**
 * Device-local custom question banks (decks) and per-bank quiz progress.
 * Bank names are stored on custom questions (`CustomQuestion.bank`); banks are
 * derived from active questions — no upload/cloud step is needed to group them.
 */
import {
  cleanBankName,
  customQuizId,
  type CustomQuestion,
  type QStat,
} from './core';

export { cleanBankName };

export const BANK_FILTER_ALL = '__all__';
export const BANK_FILTER_UNCLASSIFIED = '__unclassified__';
export const BANK_FILTER_PREFIX = 'bank:';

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

/**
 * Unique banks present in `questions`, optionally merged with online shared
 * bank classification names (zero local count when not used yet); unclassified
 * sorted last.
 */
export function listCustomBanks(
  questions: readonly Pick<CustomQuestion, 'bank'>[],
  extraNames: readonly unknown[] = [],
): CustomBankOption[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const name = customQuestionBank(q);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const raw of extraNames) {
    const name = cleanBankName(raw);
    if (name && !counts.has(name)) counts.set(name, 0);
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

export type OnlineBankCatalog = {
  /** Unique online shared-bank titles, used as the shared classification. */
  names: string[];
  /** Titles uploaded by the signed-in account (`mine`). */
  ownedNames: string[];
};

/** Derive the online shared-bank classification names from plaza summaries. */
export function onlineBankCatalog(
  banks: readonly { title: string; mine?: boolean }[],
): OnlineBankCatalog {
  const names = new Set<string>();
  const owned = new Set<string>();
  for (const b of banks) {
    const name = cleanBankName(b.title);
    if (!name) continue;
    names.add(name);
    if (b.mine === true) owned.add(name);
  }
  return { names: Array.from(names), ownedNames: Array.from(owned) };
}

/** Validate the cached online catalog read from local storage. */
export function normalizeOnlineBankCatalog(raw: unknown): OnlineBankCatalog {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { names: [], ownedNames: [] };
  const o = raw as Record<string, unknown>;
  const names = new Set<string>();
  for (const v of Array.isArray(o.names) ? o.names : []) {
    if (typeof v !== 'string') continue;
    const name = cleanBankName(v);
    if (name) names.add(name);
  }
  const owned = new Set<string>();
  for (const v of Array.isArray(o.ownedNames) ? o.ownedNames : []) {
    if (typeof v !== 'string') continue;
    const name = cleanBankName(v);
    if (name && names.has(name)) owned.add(name);
  }
  return { names: Array.from(names), ownedNames: Array.from(owned) };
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
