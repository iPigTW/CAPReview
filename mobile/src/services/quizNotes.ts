/**
 * Device-local quiz notes storage (`capreview.notes.v1`).
 * Intentionally not synced to Firestore; only this device's AsyncStorage
 * (localStorage on web) is used.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  QUIZ_NOTES_KEY,
  deleteQuizNoteIn,
  normalizeQuizNotes,
  saveQuizNoteIn,
  type QuizNote,
  type QuizNoteInput,
} from '@/lib/notes';

export async function loadQuizNotes(): Promise<QuizNote[]> {
  try {
    const raw = await AsyncStorage.getItem(QUIZ_NOTES_KEY);
    if (!raw) return [];
    return normalizeQuizNotes(JSON.parse(raw));
  } catch {
    return [];
  }
}

async function persistNotes(notes: QuizNote[]): Promise<void> {
  try {
    await AsyncStorage.setItem(QUIZ_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // Local note persistence is best-effort; UI keeps the in-memory result.
  }
}

export async function saveStoredQuizNote(
  input: QuizNoteInput,
  now: Date = new Date(),
): Promise<{ notes: QuizNote[]; note: QuizNote | null }> {
  const notes = await loadQuizNotes();
  const result = saveQuizNoteIn(notes, input, now);
  if (result.note) await persistNotes(result.notes);
  return result;
}

export async function deleteStoredQuizNote(id: string): Promise<QuizNote[]> {
  const notes = await loadQuizNotes();
  const next = deleteQuizNoteIn(notes, id);
  await persistNotes(next);
  return next;
}
