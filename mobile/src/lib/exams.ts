import { EXAM_IMAGE_MAP, type ExamImageAsset } from './examImageMap';

export type ExamSubject = 'chinese' | 'english' | 'math' | 'social' | 'natural';

export type ExamQuestion = {
  id: string;
  year: number;
  subject: ExamSubject;
  subjectLabel: string;
  no: number;
  chapterId: string;
  stem: string;
  groupText: string;
  options: string[];
  /** 0–3 for A–D, or -1 when the official answer key is unavailable. */
  answer: number;
  explain: string;
  note: string;
  usable: boolean;
  /** Image keys of original-paper crops for this question (full question or figure). */
  images: string[];
  /** Image keys of the shared reading passage (原卷選文), when it contains figures/tables or text is unreliable. */
  passageImages: string[];
  /** True when the options are (partly) graphics or text extraction is unreliable: show original-paper image instead. */
  optionsFromImage: boolean;
};

export type RawExams = {
  subjects: Record<ExamSubject, string>;
  questions: ExamQuestion[];
};

// Live exam-bank collections, hydrated at startup from the cloud bank (see
// cloudBank.ts) or by test-preload.ts. Mutating in place keeps every importer's
// live bindings and object references valid.
export const EXAM_SUBJECTS = {} as Record<ExamSubject, string>;
export const examQuestions: ExamQuestion[] = [];
export const examQuestionMap: Record<string, ExamQuestion> = {};
export const EXAM_YEARS: number[] = [];
export const examByChapter: Record<string, ExamQuestion[]> = {};

export type ExamPaper = { year: number; subject: ExamSubject; label: string; questions: ExamQuestion[] };
export const examPapers: ExamPaper[] = [];

/** Replace the live exam bank in place. Throws on malformed payloads. */
export function hydrateExamBank(raw: unknown): void {
  const data = raw as RawExams;
  if (!data || typeof data !== 'object' || !Array.isArray(data.questions)) {
    throw new Error('歷屆題庫格式不正確');
  }
  for (const key of Object.keys(EXAM_SUBJECTS) as ExamSubject[]) delete EXAM_SUBJECTS[key];
  if (data.subjects && typeof data.subjects === 'object') Object.assign(EXAM_SUBJECTS, data.subjects);

  examQuestions.splice(0, examQuestions.length, ...data.questions);

  for (const key of Object.keys(examQuestionMap)) delete examQuestionMap[key];
  for (const q of examQuestions) examQuestionMap[q.id] = q;

  EXAM_YEARS.splice(
    0,
    EXAM_YEARS.length,
    ...[...new Set(examQuestions.map((q) => q.year))].sort((a, b) => b - a),
  );

  for (const key of Object.keys(examByChapter)) delete examByChapter[key];
  for (const q of examQuestions) {
    (examByChapter[q.chapterId] ??= []).push(q);
  }
  for (const list of Object.values(examByChapter)) {
    list.sort((a, b) => b.year - a.year || a.no - b.no);
  }

  examPapers.splice(0, examPapers.length);
  for (const year of EXAM_YEARS) {
    for (const subject of Object.keys(EXAM_SUBJECTS) as ExamSubject[]) {
      const questions = examQuestions.filter((q) => q.year === year && q.subject === subject);
      if (questions.length) {
        examPapers.push({ year, subject, label: EXAM_SUBJECTS[subject], questions });
      }
    }
  }
}

export function examPaper(year: number, subject: string): ExamPaper | undefined {
  return examPapers.find((p) => p.year === year && p.subject === subject);
}

export function chapterExamCount(chapterId: string): number {
  return examByChapter[chapterId]?.length ?? 0;
}

export const EXAM_ANSWER_KEYS = ['A', 'B', 'C', 'D'];

/* ------------------------------------------------------------------ */
/* Original-paper images (原卷圖片)                                    */
/* ------------------------------------------------------------------ */

/** Asset metadata for an image key, or undefined when the key is unknown. */
export function examImage(key: string): ExamImageAsset | undefined {
  return EXAM_IMAGE_MAP[key];
}

/** True when the question has any original-paper image (question crop or passage crop). */
export function questionHasImages(q: Pick<ExamQuestion, 'images' | 'passageImages'>): boolean {
  return (q.images?.length ?? 0) > 0 || (q.passageImages?.length ?? 0) > 0;
}

/** True when the question itself has an original-paper crop (not only a passage image). */
export function questionHasOwnImage(q: Pick<ExamQuestion, 'images'>): boolean {
  return (q.images?.length ?? 0) > 0;
}

const PAGE_103_RE = /^103-[a-z]+-p(\d+)$/;

/** Human-readable caption for an image key. */
export function examImageLabel(key: string, kind: 'passage' | 'question'): string {
  if (kind === 'passage') return '原卷選文';
  const page = PAGE_103_RE.exec(key);
  if (page) return `103 年原卷頁面（第 ${Number(page[1])} 頁）`;
  if (key.endsWith('-fig')) return '原卷圖表';
  return '原卷題目';
}

/**
 * Notes were written when the text extraction was all we had ("缺少圖(二)…").
 * Once the original-paper image is shown, those notes are obsolete and hidden.
 */
export function examDisplayNote(q: ExamQuestion): string {
  if (questionHasImages(q)) return '';
  return q.note || '';
}

/** True when the question is fully answerable from the app (text options or original-paper image). */
export function examQuestionSelfContained(q: ExamQuestion): boolean {
  return q.usable || questionHasImages(q);
}
