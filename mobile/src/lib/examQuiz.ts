/**
 * Past-exam quiz helpers: filtering the exam bank, building quiz launch
 * parameters for the standalone drill and chapter quizzes with exam questions,
 * and rebuilding the same scope from a history record ("再測一次").
 */
import {
  VOL_LABEL,
  bankQuestion,
  chapterMap,
  shuffle,
  subjectMap,
  type Chapter,
  type HistoryRecord,
  type LaunchParams,
  type Mode,
  type RetrySpec,
} from './core';
import {
  EXAM_SUBJECTS,
  EXAM_YEARS,
  examByChapter,
  examQuestions,
  type ExamQuestion,
  type ExamSubject,
} from './exams';

export const EXAM_FILTER_SUBJECTS: ExamSubject[] = ['chinese', 'english', 'math', 'social', 'natural'];
/** 0 means 全部 (every question matching the current exam filters, in original paper order). */
export const EXAM_COUNT_OPTIONS = [10, 20, 30, 0] as const;
export const CHAPTER_EXAM_COUNT_OPTIONS = [5, 10, 20] as const;

/**
 * Original paper order: newer year first, then subject order (as listed in
 * EXAM_FILTER_SUBJECTS), then the original question number.
 */
export function compareExamOriginalOrder(a: ExamQuestion, b: ExamQuestion): number {
  return (
    b.year - a.year ||
    EXAM_FILTER_SUBJECTS.indexOf(a.subject) - EXAM_FILTER_SUBJECTS.indexOf(b.subject) ||
    a.no - b.no
  );
}

export function filterExamQuestions(opts: {
  years?: number[];
  subjects?: string[];
}): ExamQuestion[] {
  const years = opts.years && opts.years.length ? new Set(opts.years) : null;
  const subjects = opts.subjects && opts.subjects.length ? new Set(opts.subjects) : null;
  return examQuestions
    .filter((q) => (!years || years.has(q.year)) && (!subjects || subjects.has(q.subject)))
    .sort(compareExamOriginalOrder);
}

export function examFilterLabel(years: number[], subjects: string[]): string {
  const allYears = years.length === 0 || years.length === EXAM_YEARS.length;
  const allSubs = subjects.length === 0 || subjects.length === EXAM_FILTER_SUBJECTS.length;
  const yearPart = allYears
    ? '全部年度'
    : years.length === 1
      ? `${years[0]} 年會考`
      : `${years.length} 個年度`;
  const subjPart = allSubs
    ? '全科目'
    : subjects.length === 1
      ? (EXAM_SUBJECTS[subjects[0] as ExamSubject] ?? subjects[0])
      : `${subjects.length} 科`;
  return `${yearPart}・${subjPart}`;
}

/**
 * Standalone past-exam drill (year / subject filters). Returns null when no question matches.
 * Choosing 全部 (count 0, or a count covering the whole pool) keeps the original paper order;
 * partial counts sample randomly.
 */
export function buildExamQuizParams(opts: {
  mode: Mode;
  years: number[];
  subjects: string[];
  count: number;
}): LaunchParams | null {
  const pool = filterExamQuestions({ years: opts.years, subjects: opts.subjects });
  if (!pool.length) return null;
  const retrySpec: RetrySpec = {
    kind: 'exam',
    years: opts.years.slice(),
    subjects: opts.subjects.slice(),
    count: opts.count,
  };
  const ids = pool.map((q) => q.id);
  // 全部：count 0，或所選題數已涵蓋整個範圍（例如選 30 題但該卷只有 25 題）。
  const allQuestions = opts.count === 0 || opts.count >= ids.length;
  const wanted = allQuestions ? ids.length : Math.min(opts.count, ids.length);
  return {
    mode: opts.mode,
    vols: [],
    subjectIds: [],
    count: wanted,
    explicitIds: ids,
    // 全部 uses the original paper order (no shuffle); partial counts draw a random sample.
    preserveOrder: allQuestions,
    label: examFilterLabel(opts.years, opts.subjects),
    retrySpec,
  };
}

/**
 * Chapter quiz: the chapter's own 4 questions, plus any active custom questions
 * from the same subject, plus (optionally) a random sample of the past-exam
 * questions mapped to that chapter.
 */
export function buildChapterQuizParams(
  ch: Chapter,
  examCount: number,
  mode: Mode = 'practice',
  customIds: string[] = [],
): LaunchParams {
  const examQs = examByChapter[ch.id] ?? [];
  const picked =
    examCount > 0
      ? shuffle(examQs.map((q) => q.id)).slice(0, Math.min(examCount, examQs.length))
      : [];
  const activeCustomIds = customIds.filter((id) => !!bankQuestion(id));
  const ids = [...ch.quiz.map((q) => q.id), ...activeCustomIds, ...picked];
  const subject = subjectMap[ch.subjectId];
  const extras = [
    ...(activeCustomIds.length ? ['含自訂'] : []),
    ...(picked.length ? [picked.length && !activeCustomIds.length ? '含歷屆' : '歷屆'] : []),
  ];
  const label = `${subject?.name ?? ch.subjectId}・${ch.vol ? (VOL_LABEL[ch.vol] ?? ch.vol) : '自訂'}・${ch.title}${
    extras.length ? `（${extras.join('、')}）` : ''
  }`;
  const retrySpec: RetrySpec = {
    kind: 'chapter',
    chapterId: ch.id,
    examCount: picked.length,
    ...(activeCustomIds.length ? { customIds: activeCustomIds.slice() } : {}),
  };
  return {
    mode,
    vols: ch.vol ? [ch.vol] : [],
    subjectIds: [ch.subjectId],
    count: ids.length,
    explicitIds: ids,
    label,
    retrySpec,
  };
}

/** "不加入" is handled by the screen; this lists the positive choices for a chapter. */
export function chapterExamCountChoices(total: number): { value: number; label: string }[] {
  if (total <= 0) return [];
  const out: { value: number; label: string }[] = CHAPTER_EXAM_COUNT_OPTIONS.filter((n) => n < total).map(
    (n) => ({ value: n, label: `${n} 題` }),
  );
  out.push({ value: total, label: `全部（${total} 題）` });
  return out;
}

/** Rebuild the same quiz scope from a completed record; null for older records. */
export function retryParamsForRecord(rec: HistoryRecord): LaunchParams | null {
  const spec = rec.retrySpec;
  if (!spec) return null;
  if (spec.kind === 'exam') {
    return buildExamQuizParams({
      mode: rec.mode,
      years: spec.years,
      subjects: spec.subjects,
      count: spec.count,
    });
  }
  if (spec.kind === 'custom') {
    const ids = spec.questionIds.filter((id) => !!bankQuestion(id));
    if (!ids.length) return null;
    return {
      mode: rec.mode,
      vols: [],
      subjectIds: [],
      count: ids.length,
      explicitIds: ids,
      label: `我的題庫・${ids.length} 題`,
      retrySpec: { kind: 'custom', questionIds: ids },
    };
  }
  const ch = chapterMap[spec.chapterId];
  if (!ch) return null;
  return buildChapterQuizParams(ch, spec.examCount, rec.mode, spec.customIds ?? []);
}
