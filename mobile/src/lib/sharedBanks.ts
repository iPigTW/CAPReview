/**
 * Pure helpers for the public shared question-bank plaza: validation aligned
 * with the Cloudflare Pages Function, conversion between local custom questions
 * and shared-pack questions, duplicate-safe import and client-side filtering.
 */
import {
  subjectMap,
  type CustomQuestion,
  type CustomQuestionInput,
} from './core';

export const SHARED_TITLE_MAX = 60;
export const SHARED_DESCRIPTION_MAX = 300;
export const SHARED_AUTHOR_MAX = 30;
export const SHARED_TOPIC_MAX = 120;
export const SHARED_QUESTION_MAX = 1500;
export const SHARED_OPTION_MAX = 300;
export const SHARED_EXPLANATION_MAX = 1200;
export const SHARED_MAX_QUESTIONS = 100;

export type SharedQuestion = {
  subjectId: string;
  topic: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
};

export type SharedBankDraft = {
  title: string;
  description: string;
  author: string;
  questions: SharedQuestion[];
};

export type SharedBankSummary = {
  id: string;
  title: string;
  description: string;
  author: string;
  questionCount: number;
  subjectIds: string[];
  createdAt: number;
  updatedAt: number;
  /** Set by the API when the request carries a signed-in user's ID token. */
  mine?: boolean;
};

export type SharedBankPack = SharedBankSummary & { questions: SharedQuestion[] };

export type SharedDraftLike = {
  title?: unknown;
  description?: unknown;
  author?: unknown;
  questions?: unknown;
};

function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

export function cleanSharedQuestion(raw: unknown): SharedQuestion | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const subjectId = typeof o.subjectId === 'string' ? o.subjectId : '';
  const question = cleanText(o.question);
  const explanation = cleanText(o.explanation);
  const topic = cleanText(o.topic);
  if (!subjectMap[subjectId] || !question || question.length > SHARED_QUESTION_MAX) return null;
  if (explanation.length > SHARED_EXPLANATION_MAX || topic.length > SHARED_TOPIC_MAX) return null;
  if (!Array.isArray(o.options) || o.options.length !== 4) return null;
  const options = o.options.map((x) => cleanText(x));
  if (options.some((x) => !x || x.length > SHARED_OPTION_MAX)) return null;
  const answer = o.answer;
  if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  return { subjectId, topic, question, options, answer, explanation };
}

/** Friendly validation message for a publish draft, or null when valid. */
export function validateSharedDraft(raw: SharedDraftLike): string | null {
  const title = cleanText(raw.title);
  if (!title) return '請填寫題庫名稱';
  if (title.length > SHARED_TITLE_MAX) return `題庫名稱最多 ${SHARED_TITLE_MAX} 字`;
  const author = cleanText(raw.author);
  if (author.length > SHARED_AUTHOR_MAX) return `作者名稱最多 ${SHARED_AUTHOR_MAX} 字`;
  const description = cleanText(raw.description);
  if (description.length > SHARED_DESCRIPTION_MAX) return `題庫說明最多 ${SHARED_DESCRIPTION_MAX} 字`;
  if (!Array.isArray(raw.questions) || raw.questions.length < 1) return '題庫至少需要 1 道題目';
  if (raw.questions.length > SHARED_MAX_QUESTIONS) return `題庫最多分享 ${SHARED_MAX_QUESTIONS} 道題目`;
  for (const q of raw.questions) {
    if (!cleanSharedQuestion(q)) return '題目格式不正確：每題需有科目、題幹、四個選項、正解（A–D）與不超過字數上限的解析';
  }
  return null;
}

/** Validate and trim a publish draft; null when invalid. */
export function normalizeSharedDraft(raw: SharedDraftLike): SharedBankDraft | null {
  if (validateSharedDraft(raw)) return null;
  const questions: SharedQuestion[] = [];
  for (const q of raw.questions as unknown[]) {
    const cleaned = cleanSharedQuestion(q);
    if (cleaned) questions.push(cleaned);
  }
  return {
    title: cleanText(raw.title),
    description: cleanText(raw.description),
    author: cleanText(raw.author) || '匿名同學',
    questions,
  };
}

/** Pick the shareable subset of local custom questions (skips soft-deleted ones). */
export function sharedQuestionsFromCustom(list: CustomQuestion[] | undefined | null): SharedQuestion[] {
  return (list ?? [])
    .filter((q) => !q.deleted)
    .map((q) => ({
      subjectId: q.subjectId,
      topic: q.topic,
      question: q.question,
      options: q.options.slice(),
      answer: q.answer,
      explanation: q.explanation,
    }));
}

/** Stable content key used to avoid importing the same question twice. */
export function sharedQuestionImportKey(q: Pick<SharedQuestion, 'subjectId' | 'question' | 'options' | 'answer'>): string {
  return [q.subjectId, q.question, q.options.join('\u0001'), String(q.answer)].join('\u0002');
}

/**
 * Convert a downloaded shared pack into local custom-question inputs, skipping
 * questions that already exist (same content) and malformed questions.
 */
export function sharedBankImportInputs(
  pack: Pick<SharedBankPack, 'title' | 'questions'>,
  existing: CustomQuestion[] | undefined | null,
): { inputs: CustomQuestionInput[]; skipped: number } {
  const seen = new Set(
    (existing ?? [])
      .filter((q) => !q.deleted)
      .map((q) => sharedQuestionImportKey(q)),
  );
  const inputs: CustomQuestionInput[] = [];
  let skipped = 0;
  for (const raw of pack.questions ?? []) {
    const q = cleanSharedQuestion(raw);
    if (!q) {
      skipped += 1;
      continue;
    }
    const key = sharedQuestionImportKey(q);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    inputs.push({
      subjectId: q.subjectId,
      topic: q.topic,
      question: q.question,
      options: q.options,
      answer: q.answer,
      explanation: q.explanation,
      source: 'shared',
      sourceTitle: cleanText(pack.title).slice(0, 60) || '共享題庫',
    });
  }
  return { inputs, skipped };
}

/** Client-side search/subject filter for the plaza (newest updated first). */
export function filterSharedBanks(
  banks: SharedBankSummary[],
  opts: { query?: string; subjectId?: string },
): SharedBankSummary[] {
  const query = String(opts.query ?? '').trim().toLowerCase();
  const subjectId = opts.subjectId && opts.subjectId !== 'all' ? opts.subjectId : '';
  const tokens = query.split(/\s+/).filter(Boolean);
  return banks
    .filter((b) => {
      if (subjectId && !b.subjectIds.includes(subjectId)) return false;
      if (!tokens.length) return true;
      const hay = `${b.title} ${b.author} ${b.description}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
}

export const DEFAULT_ADMIN_EMAIL = 'diegogamingtw@gmail.com';

/** True when the signed-in Google account is authorized to open the in-app admin panel. */
export function isAdminAccount(
  user: { email?: string | null } | null | undefined,
  configuredEmails = process.env.EXPO_PUBLIC_ADMIN_EMAILS,
): boolean {
  const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (!email) return false;
  const list = String(configuredEmails || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const allowed = list.length ? list : [DEFAULT_ADMIN_EMAIL];
  return allowed.includes(email);
}
