/**
 * Pure helpers for device-local quiz notes. Notes are stored under
 * `capreview.notes.v1` (AsyncStorage / localStorage on web) and are not synced
 * to Firestore. Kept RN-free so `bun test` can cover normalization/upsert.
 */

export const QUIZ_NOTES_KEY = 'capreview.notes.v1';
export const NOTE_TEXT_MAX = 4000;
export const NOTE_TITLE_MAX = 80;
export const QUIZ_NOTES_LIMIT = 200;

export type QuizNote = {
  id: string;
  title: string;
  text: string;
  /** Active quiz session id when written from /quiz/run; empty for manual notes. */
  sessionId: string;
  createdAt: number;
  updatedAt: number;
};

export type QuizNoteInput = {
  id?: string;
  title?: string;
  text: string;
  sessionId?: string;
};

function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, max);
}

function sortNotes(notes: QuizNote[]): QuizNote[] {
  return notes.slice().sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
}

function timestamp(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/** Tolerantly parse stored JSON into valid, newest-first, de-duplicated notes. */
export function normalizeQuizNotes(raw: unknown): QuizNote[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: QuizNote[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = cleanText(obj.text, NOTE_TEXT_MAX);
    if (!text) continue;
    let id = typeof obj.id === 'string' ? obj.id.trim() : '';
    if (!id || seen.has(id)) {
      let suffix = out.length + 1;
      id = `note-recovered-${suffix}`;
      while (seen.has(id)) {
        suffix += 1;
        id = `note-recovered-${suffix}`;
      }
    }
    seen.add(id);
    const sessionId = typeof obj.sessionId === 'string' ? obj.sessionId.trim() : '';
    const createdAt = timestamp(obj.createdAt, 1);
    const updatedAt = Math.max(createdAt, timestamp(obj.updatedAt, createdAt));
    const rawTitle = cleanText(obj.title, NOTE_TITLE_MAX);
    out.push({
      id,
      title: rawTitle || (sessionId ? '測驗筆記' : '手動筆記'),
      text,
      sessionId,
      createdAt,
      updatedAt,
    });
  }
  return sortNotes(out).slice(0, QUIZ_NOTES_LIMIT);
}

/**
 * Create or update a note. Supplying a matching `id` edits that note; otherwise
 * a matching `sessionId` updates the quiz's existing note (one note per quiz
 * session). Empty text is ignored (returns notes unchanged + note: null).
 */
export function saveQuizNoteIn(
  notes: readonly QuizNote[],
  input: QuizNoteInput,
  now: Date = new Date(),
): { notes: QuizNote[]; note: QuizNote | null } {
  const text = cleanText(input.text, NOTE_TEXT_MAX);
  if (!text) return { notes: notes.slice(), note: null };
  const ts = now.getTime();
  const sessionId = typeof input.sessionId === 'string' ? input.sessionId.trim() : '';
  const title = cleanText(input.title, NOTE_TITLE_MAX);
  const existing = input.id ? notes.find((n) => n.id === input.id) : undefined;
  const bySession = !existing && sessionId ? notes.find((n) => n.sessionId === sessionId) : undefined;
  const target = existing ?? bySession;
  if (target) {
    const updated: QuizNote = {
      ...target,
      title: title || target.title || (target.sessionId ? '測驗筆記' : '手動筆記'),
      text,
      sessionId: target.sessionId || sessionId,
      updatedAt: Math.max(ts, target.updatedAt + 1),
    };
    return {
      notes: sortNotes(notes.map((n) => (n.id === target.id ? updated : n))),
      note: updated,
    };
  }
  let id = `note-${ts}`;
  let bump = 1;
  while (notes.some((n) => n.id === id)) {
    bump += 1;
    id = `note-${ts}-${bump}`;
  }
  const note: QuizNote = {
    id,
    title: title || (sessionId ? '測驗筆記' : '手動筆記'),
    text,
    sessionId,
    createdAt: ts,
    updatedAt: ts,
  };
  return { notes: sortNotes([...notes, note]).slice(0, QUIZ_NOTES_LIMIT), note };
}

export function deleteQuizNoteIn(notes: readonly QuizNote[], id: string): QuizNote[] {
  return notes.filter((n) => n.id !== id);
}
