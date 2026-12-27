import { describe, expect, test } from 'bun:test';

import {
  NOTE_TEXT_MAX,
  QUIZ_NOTES_LIMIT,
  deleteQuizNoteIn,
  normalizeQuizNotes,
  saveQuizNoteIn,
  type QuizNote,
} from './notes';

const T0 = new Date(2026, 11, 27, 10, 0, 0);

describe('quiz notes helpers', () => {
  test('normalizeQuizNotes tolerates corrupt entries and sorts newest first', () => {
    expect(normalizeQuizNotes(null)).toEqual([]);
    expect(normalizeQuizNotes('nope')).toEqual([]);
    const normalized = normalizeQuizNotes([
      null,
      { id: 'n1', title: '', text: '  舊筆記  ', sessionId: 's1', createdAt: 100, updatedAt: 300 },
      { id: 'n2', text: '手動筆記內容', createdAt: 200 },
      { id: 'n3', text: '   ', createdAt: 999 },
      { id: 'n1', text: '重複 id', createdAt: 50, updatedAt: 250 },
      { id: 'n4', text: 'x'.repeat(NOTE_TEXT_MAX + 20), createdAt: 150, updatedAt: 150 },
    ]);
    expect(normalized.map((n) => n.id)).toEqual(['n1', 'note-recovered-3', 'n2', 'n4']);
    expect(normalized[0]).toMatchObject({
      title: '測驗筆記',
      text: '舊筆記',
      sessionId: 's1',
      createdAt: 100,
      updatedAt: 300,
    });
    expect(normalized[1].text).toBe('重複 id');
    expect(normalized[2]).toMatchObject({ title: '手動筆記', sessionId: '', createdAt: 200, updatedAt: 200 });
    expect(normalized[3].text.length).toBe(NOTE_TEXT_MAX);
  });

  test('creates a quiz note and updates the same session note on later saves', () => {
    let notes: QuizNote[] = [];
    const first = saveQuizNoteIn(notes, { sessionId: 'session-1', title: '數學・七上', text: ' 第一次筆記 ' }, T0);
    expect(first.note).toMatchObject({
      id: `note-${T0.getTime()}`,
      title: '數學・七上',
      text: '第一次筆記',
      sessionId: 'session-1',
      updatedAt: T0.getTime(),
    });
    notes = first.notes;

    const second = saveQuizNoteIn(
      notes,
      { sessionId: 'session-1', title: '數學・七上', text: '補充第二次重點' },
      new Date(T0.getTime() + 1000),
    );
    expect(second.notes).toHaveLength(1);
    expect(second.note).toMatchObject({
      id: first.note!.id,
      createdAt: T0.getTime(),
      updatedAt: T0.getTime() + 1000,
      text: '補充第二次重點',
    });
  });

  test('manual notes create separate entries, edit by id and delete cleanly', () => {
    let notes: QuizNote[] = [];
    const a = saveQuizNoteIn(notes, { text: '手動一' }, T0);
    notes = a.notes;
    const b = saveQuizNoteIn(notes, { title: '考前提醒', text: '手動二' }, new Date(T0.getTime() + 10));
    notes = b.notes;
    expect(notes.map((n) => n.id)).toEqual([b.note!.id, a.note!.id]);
    expect(notes[0]).toMatchObject({ title: '考前提醒', sessionId: '', text: '手動二' });
    expect(notes[1].title).toBe('手動筆記');

    const edited = saveQuizNoteIn(
      notes,
      { id: a.note!.id, title: '', text: '修改後的一' },
      new Date(T0.getTime() + 20),
    );
    expect(edited.note).toMatchObject({ id: a.note!.id, title: '手動筆記', text: '修改後的一' });
    expect(edited.notes[0].id).toBe(a.note!.id);

    const afterDelete = deleteQuizNoteIn(edited.notes, b.note!.id);
    expect(afterDelete.map((n) => n.id)).toEqual([a.note!.id]);
  });

  test('ignores empty text, handles same-millisecond id collisions and caps note count', () => {
    const empty = saveQuizNoteIn([], { text: '   ' }, T0);
    expect(empty.note).toBeNull();
    expect(empty.notes).toEqual([]);

    const first = saveQuizNoteIn([], { text: '一' }, T0);
    const second = saveQuizNoteIn(first.notes, { text: '二' }, T0);
    expect(second.note!.id).toBe(`note-${T0.getTime()}-2`);

    const many: QuizNote[] = Array.from({ length: QUIZ_NOTES_LIMIT }, (_, i) => ({
      id: `old-${i}`,
      title: '筆記',
      text: `內容 ${i}`,
      sessionId: '',
      createdAt: i,
      updatedAt: i,
    }));
    const capped = saveQuizNoteIn(many, { text: '最新' }, new Date(T0.getTime() + 9999));
    expect(capped.notes).toHaveLength(QUIZ_NOTES_LIMIT);
    expect(capped.notes[0].text).toBe('最新');
  });
});
