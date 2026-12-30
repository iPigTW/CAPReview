import { afterEach, describe, expect, test } from 'bun:test';

import {
  CUSTOM_CHAPTER_TITLE_MAX,
  CUSTOM_SUBJECT_NAME_MAX,
  activeCustomChapters,
  activeCustomSubjects,
  applyCustomCurriculum,
  chapterMap,
  chapters,
  defaultState,
  deleteCustomChapterIn,
  deleteCustomSubjectIn,
  normalizeCustomChapters,
  normalizeCustomSubjects,
  saveCustomChapterIn,
  saveCustomSubjectIn,
  studiedCount,
  subjectMap,
  subjects,
  validateCustomChapterInput,
  validateCustomSubjectInput,
  visitChapterIn,
  volChapters,
  withDaily,
} from './core';
import { buildCloudDoc, emptySyncMeta, mergeCloudData } from './sync';

const NOW = new Date(2026, 11, 30, 10, 0, 0);
const LATER = new Date(2026, 11, 30, 11, 0, 0);

afterEach(() => {
  applyCustomCurriculum([], []);
});

describe('custom subjects and chapters', () => {
  test('validates and saves custom subjects with generated ids and palette colors', () => {
    const base = withDaily(defaultState(), NOW);
    expect(validateCustomSubjectInput({ name: '  ' })).toBe('請輸入科目名稱');
    expect(validateCustomSubjectInput({ name: '字'.repeat(CUSTOM_SUBJECT_NAME_MAX + 1) })).toBe(
      `科目名稱最多 ${CUSTOM_SUBJECT_NAME_MAX} 字`,
    );
    expect(validateCustomSubjectInput({ name: '程式設計', tagline: 'x'.repeat(60) })).toContain('標語');

    let s = saveCustomSubjectIn(base, { name: ' 程式設計 ', tagline: '用自己的步調學程式', description: 'Python 與邏輯' }, NOW);
    expect(s.customSubjects).toHaveLength(1);
    const subj = s.customSubjects[0];
    expect(subj.id).toMatch(/^custom-subj-/);
    expect(subj.name).toBe('程式設計');
    expect(subj.icon).toBe('程');
    expect(subj.color).toMatch(/^#[0-9A-F]{6}$/i);
    expect(subj.tint).toMatch(/^#[0-9A-F]{6}$/i);
    expect(subj.createdAt).toBe(NOW.getTime());
    expect(activeCustomSubjects(s.customSubjects)).toHaveLength(1);

    s = saveCustomSubjectIn(s, { ...subj, name: '進階程式設計', color: '#2E7D6E' }, LATER);
    expect(s.customSubjects).toHaveLength(1);
    expect(s.customSubjects[0].name).toBe('進階程式設計');
    expect(s.customSubjects[0].createdAt).toBe(NOW.getTime());
    expect(s.customSubjects[0].updatedAt).toBeGreaterThan(NOW.getTime());
    expect(s.customSubjects[0].color).toBe('#2E7D6E');

    s = deleteCustomSubjectIn(s, subj.id, LATER);
    expect(activeCustomSubjects(s.customSubjects)).toHaveLength(0);
    expect(s.customSubjects[0].deleted).toBe(true);
  });

  test('saves chapters to custom or built-in subjects, validates input, and preserves metadata', () => {
    let s = withDaily(defaultState(), NOW);
    s = saveCustomSubjectIn(s, { name: '程式設計' }, NOW);
    const subj = s.customSubjects[0];

    expect(validateCustomChapterInput({ subjectId: 'nope', vol: '7-1', title: 'x' }, s)).toBe('找不到這個科目');
    expect(validateCustomChapterInput({ subjectId: subj.id, vol: 'bad' as never, title: 'x' }, s)).toBe('請選擇冊別');
    expect(validateCustomChapterInput({ subjectId: subj.id, vol: '', title: '不選冊別也可以' }, s)).toBeNull();
    expect(validateCustomChapterInput({ subjectId: subj.id, vol: '7-1', title: '  ' }, s)).toBe('請輸入章節名稱');
    expect(
      validateCustomChapterInput(
        { subjectId: subj.id, vol: '7-1', title: '長'.repeat(CUSTOM_CHAPTER_TITLE_MAX + 1) },
        s,
      ),
    ).toContain('章節名稱最多');

    s = saveCustomChapterIn(
      s,
      { subjectId: subj.id, vol: '7-1', title: '變數與資料型別', subtitle: 'Python 入門', content: '重點一\n重點二' },
      NOW,
    );
    s = saveCustomChapterIn(
      s,
      { subjectId: 'math', vol: '8-1', title: '我的補充公式', content: '公式筆記' },
      new Date(NOW.getTime() + 1000),
    );
    expect(s.customChapters).toHaveLength(2);
    const ch = s.customChapters.find((c) => c.subjectId === subj.id)!;
    expect(ch.id).toMatch(/^custom-ch-/);
    expect(ch.content).toBe('重點一\n重點二');
    expect(activeCustomChapters(s.customChapters)).toHaveLength(2);

    s = saveCustomChapterIn(
      s,
      { subjectId: subj.id, title: '沒有冊別的章節', content: '獨立筆記' },
      new Date(NOW.getTime() + 500),
    );
    const noVol = s.customChapters.find((c) => c.title === '沒有冊別的章節')!;
    expect(noVol.vol).toBeUndefined();
    expect(activeCustomChapters(s.customChapters)).toHaveLength(3);
    s = deleteCustomChapterIn(s, noVol.id, LATER);

    // Save a chapter through update-style input (existing id) keeps createdAt and bumps updatedAt.
    const edited = saveCustomChapterIn(
      s,
      { ...ch, title: '變數、常數與型別', content: '更新後內容' },
      LATER,
    );
    const updated = edited.customChapters.find((c) => c.id === ch.id)!;
    expect(updated.title).toBe('變數、常數與型別');
    expect(updated.createdAt).toBe(ch.createdAt);
    expect(updated.updatedAt).toBe(LATER.getTime());

    const deletedChapter = deleteCustomChapterIn(edited, ch.id, LATER);
    expect(activeCustomChapters(deletedChapter.customChapters).map((c) => c.id)).not.toContain(ch.id);

    const deletedSubject = deleteCustomSubjectIn(s, subj.id, LATER);
    expect(activeCustomSubjects(deletedSubject.customSubjects)).toHaveLength(0);
    expect(activeCustomChapters(deletedSubject.customChapters).some((c) => c.subjectId === subj.id)).toBe(false);
    // Deleting a built-in subject id is a no-op.
    expect(deleteCustomSubjectIn(s, 'math', LATER)).toBe(s);
  });

  test('normalizers tolerant of malformed persisted records and dedupe by updatedAt', () => {
    const subjectsRaw = normalizeCustomSubjects([
      null,
      { id: 'bad-id', name: 'bad' },
      { id: 'custom-subj-a', name: '', createdAt: 1, updatedAt: 1 },
      { id: 'custom-subj-a', name: '舊名稱', createdAt: 1, updatedAt: 2 },
      { id: 'custom-subj-a', name: '新名稱', createdAt: 1, updatedAt: 5 },
    ]);
    expect(subjectsRaw).toHaveLength(1);
    expect(subjectsRaw[0].name).toBe('新名稱');

    const chaptersRaw = normalizeCustomChapters([
      { id: 'custom-ch-a', subjectId: 'math', vol: '7-1', title: '舊', createdAt: 1, updatedAt: 1 },
      { id: 'custom-ch-a', subjectId: 'math', vol: '7-1', title: '新', content: ' 內文 ', createdAt: 1, updatedAt: 4 },
      { id: 'custom-ch-b', subjectId: 'math', vol: 'bad', title: 'bad' },
      { id: 'custom-ch-c', subjectId: 'math', vol: '8-1', title: '沒有標題' },
    ]);
    expect(chaptersRaw).toHaveLength(2);
    expect(chaptersRaw.find((c) => c.id === 'custom-ch-a')?.title).toBe('新');
    expect(normalizeCustomSubjects(null)).toEqual([]);
    expect(normalizeCustomChapters(undefined)).toEqual([]);
  });

  test('custom chapter visits count as studied while invalid ids are ignored', () => {
    let s = withDaily(defaultState(), NOW);
    s = saveCustomSubjectIn(s, { name: '程式設計' }, NOW);
    s = saveCustomChapterIn(s, { subjectId: s.customSubjects[0].id, vol: '7-1', title: '迴圈' }, NOW);
    const id = s.customChapters[0].id;
    const visited = visitChapterIn(s, id, NOW);
    expect(visited.studied[id]).toBe(NOW.getTime());
    expect(visited.daily.read).toBe(1);
    expect(visited.lastChapter).toBe(id);
    expect(visitChapterIn(s, 'missing-chapter', NOW)).toBe(s);
  });

  test('applying custom curriculum overlays live subjects, chapters, volumes and maps, then restores', () => {
    const baseSubjectCount = subjects.length;
    const baseChapterCount = chapters.length;
    let s = withDaily(defaultState(), NOW);
    s = saveCustomSubjectIn(s, { name: '程式設計', tagline: '程式筆記' }, NOW);
    const subj = s.customSubjects[0];
    s = saveCustomChapterIn(s, { subjectId: subj.id, vol: '7-1', title: '變數與型別', content: '筆記內容' }, NOW);
    s = saveCustomChapterIn(s, { subjectId: 'math', vol: '8-1', title: '我的補充公式', content: '公式' }, new Date(NOW.getTime() + 1));
    s = saveCustomChapterIn(s, { subjectId: subj.id, title: '無冊別筆記', content: '自由複習' }, new Date(NOW.getTime() + 2));
    const customSubjChapter = s.customChapters.find((c) => c.title === '變數與型別')!;
    const mathChapter = s.customChapters.find((c) => c.subjectId === 'math')!;
    const noVolChapter = s.customChapters.find((c) => c.title === '無冊別筆記')!;

    try {
      applyCustomCurriculum(s.customSubjects, s.customChapters);
      expect(subjects.length).toBe(baseSubjectCount + 1);
      expect(chapters.length).toBe(baseChapterCount + 3);
      expect(subjectMap[subj.id]).toMatchObject({ name: '程式設計', custom: true, count: 2 });
      expect(chapterMap[customSubjChapter.id]).toMatchObject({
        title: '變數與型別',
        subjectId: subj.id,
        vol: '7-1',
        custom: true,
      });
      expect(chapterMap[mathChapter.id]).toMatchObject({ subjectId: 'math', vol: '8-1', custom: true });
      expect(subjectMap.math.chapters.map((c) => c.id)).toContain(mathChapter.id);
      expect(volChapters['7-1'].map((c) => c.id)).toContain(customSubjChapter.id);
      expect(volChapters['8-1'].map((c) => c.id)).toContain(mathChapter.id);
      expect(chapterMap[noVolChapter.id]).toMatchObject({ title: '無冊別筆記', subjectId: subj.id, custom: true });
      expect(chapterMap[noVolChapter.id]?.vol).toBeUndefined();
      expect(Object.values(volChapters).flat().some((c) => c.id === noVolChapter.id)).toBe(false);
      expect(studiedCount({ ...s, studied: { [mathChapter.id]: 1 } }, subjectMap.math.chapters)).toBe(1);
      expect(() => studiedCount(s, subjects)).not.toThrow();
    } finally {
      applyCustomCurriculum([], []);
    }
    expect(subjects.length).toBe(baseSubjectCount);
    expect(chapters.length).toBe(baseChapterCount);
    expect(chapterMap[customSubjChapter.id]).toBeUndefined();
    expect(subjectMap[subj.id]).toBeUndefined();
    expect(subjectMap.math.chapters.some((c) => c.id === mathChapter.id)).toBe(false);
  });

  test('custom subjects and chapters persist in cloud docs and merge newer edits', () => {
    const local = withDaily(defaultState(), NOW);
    let s = saveCustomSubjectIn(local, { name: '舊科目名稱' }, NOW);
    s = saveCustomChapterIn(
      s,
      { subjectId: s.customSubjects[0].id, vol: '7-1', title: '舊章節', content: '舊內容' },
      NOW,
    );
    const meta = { ...emptySyncMeta(), tombstones: { bookmarks: {}, wrong: {} } };
    const doc = buildCloudDoc(s, meta);
    expect(doc.state.customSubjects).toHaveLength(1);
    expect(doc.state.customChapters).toHaveLength(1);
    expect(doc.state.customChapters[0].title).toBe('舊章節');

    const remoteBase = saveCustomSubjectIn(
      defaultState(),
      { id: s.customSubjects[0].id, name: '遠端科目名稱' },
      LATER,
    );
    const remote = saveCustomChapterIn(
      remoteBase,
      {
        id: s.customChapters[0].id,
        subjectId: remoteBase.customSubjects[0].id,
        vol: '7-1',
        title: '遠端章節',
        content: '遠端內容',
      },
      LATER,
    );
    const merged = mergeCloudData(
      s,
      { ...meta, updatedAt: NOW.getTime() },
      buildCloudDoc(remote, { ...meta, updatedAt: LATER.getTime() }),
    );
    expect(merged.state.customSubjects).toHaveLength(1);
    expect(merged.state.customSubjects[0].name).toBe('遠端科目名稱');
    expect(merged.state.customChapters).toHaveLength(1);
    expect(merged.state.customChapters[0].title).toBe('遠端章節');
    expect(merged.changedLocal).toBe(true);
  });
});
