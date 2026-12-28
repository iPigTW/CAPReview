import { describe, expect, test } from 'bun:test';

import appConfig from '../../app.json';
import {
  APP_VERSION,
  COUNT_OPTIONS,
  DOMAINS,
  MODE_LABEL,
  QUIZ_KEYS,
  SEARCH_SUGGESTIONS,
  SHORT_NAME,
  STORAGE_KEY,
  VOLS,
  VOL_KEYS,
  VOL_LABEL,
  activeStreak,
  advanceSession,
  applyPick,
  chapterMap,
  chapterMastery,
  chapters,
  courseMastery,
  createSession,
  dailyTasks,
  defaultState,
  doSearch,
  effectiveCount,
  examInfo,
  fmtClock,
  fmtDateTime,
  fmtDuration,
  getDaily,
  greetingFor,
  highlightSegments,
  masteredCount,
  mergeLoadedState,
  normalizeFigures,
  overallAnswered,
  quizMap,
  quizzesIn,
  recordAnswerIn,
  remapExplanationLetters,
  scopeLabelOf,
  searchSnippet,
  shuffle,
  sortedBookmarkIds,
  sortedWrongIds,
  studiedCount,
  subjectMap,
  subjects,
  toggleSubject,
  toggleVolume,
  tokenizeQuery,
  totalChapters,
  totalQuizzes,
  visitChapterIn,
  volChapters,
  withDaily,
  type AppState,
  type QuizSelection,
} from './core';

const NOW = new Date(2026, 11, 23, 12, 0, 0); // 2026-12-23 12:00 local
const DAY2 = new Date(2026, 11, 24, 9, 0, 0);
const DAY3 = new Date(2026, 11, 25, 9, 0, 0);

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function base(): AppState {
  return withDaily(defaultState(), NOW);
}

function answer(state: AppState, quizId: string, chosen: number | null, correct: boolean, now = NOW): AppState {
  return recordAnswerIn(state, quizId, chosen, correct, now);
}

describe('curriculum index', () => {
  test('9 subjects / 222 chapters / 888 quizzes', () => {
    expect(subjects.length).toBe(9);
    expect(chapters.length).toBe(222);
    expect(Object.keys(quizMap).length).toBe(888);
    expect(totalChapters).toBe(222);
    expect(totalQuizzes).toBe(888);
    expect(subjects.reduce((n, s) => n + s.count, 0)).toBe(222);
  });

  test('chapter and quiz id formats', () => {
    const first = chapters[0];
    expect(first.id).toBe('chinese-7-1-1');
    expect(first.quiz[0].id).toBe('chinese-7-1-1-q1');
    expect(first.quiz[1].id).toBe('chinese-7-1-1-q2');
    for (const ch of chapters) {
      expect(chapterMap[ch.id]).toBe(ch);
      expect(ch.quiz.length).toBeGreaterThanOrEqual(4);
      ch.quiz.forEach((q, qi) => {
        expect(q.id).toBe(`${ch.id}-q${qi + 1}`);
      });
      for (const q of ch.quiz) {
        expect(quizMap[q.id]).toBe(q);
        expect(q.options.length).toBe(4);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(4);
        expect(new Set(q.options).size).toBe(4);
      }
    }
  });

  test('chapter details and comparison tables are normalized', () => {
    let detailTotal = 0;
    let tableTotal = 0;
    for (const ch of chapters) {
      expect(Array.isArray(ch.details)).toBe(true);
      expect(Array.isArray(ch.tables)).toBe(true);
      expect(ch.details.length).toBeGreaterThanOrEqual(4);
      expect(ch.details.length).toBeLessThanOrEqual(6);
      expect(ch.tables.length).toBeLessThanOrEqual(2);
      detailTotal += ch.details.length;
      tableTotal += ch.tables.length;
      for (const d of ch.details) {
        expect(typeof d.h).toBe('string');
        expect(d.h.length).toBeGreaterThanOrEqual(10);
        expect(d.t.length).toBeGreaterThan(80);
      }
      for (const tb of ch.tables) {
        expect(tb.headers.length).toBeGreaterThanOrEqual(2);
        for (const row of tb.rows) {
          expect(row.length).toBe(tb.headers.length);
          for (const cell of row) expect(cell.length).toBeGreaterThan(0);
        }
      }
    }
    expect(detailTotal).toBe(1185);
    expect(tableTotal).toBe(327);

    // The 清末變局 chapter carries extended explanations and the
    // 自強運動 / 戊戌變法 / 庚子後新政 comparison table.
    const ch = chapterMap['history-8-1-6'];
    expect(ch.title).toContain('清末變局');
    expect(ch.details.length).toBe(5);
    expect(ch.details.some((d) => d.h.includes('庚子後新政'))).toBe(true);
    expect(ch.tables.length).toBe(2);
    const reforms = ch.tables[0];
    expect(reforms.title).toContain('清末三大改革');
    expect(reforms.headers).toContain('自強運動（洋務）1861–1894');
    expect(reforms.headers).toContain('戊戌變法（維新）1898');
    expect(reforms.headers).toContain('庚子後新政 1901–1911');
    expect(reforms.rows.find((r) => r[0] === '改革層次')?.slice(1)).toEqual([
      '器物／軍事技術',
      '政治制度與教育',
      '較全面制度調整',
    ]);
    expect(ch.tables[1].rows.map((r) => r[0])).toEqual([
      '南京條約',
      '天津／北京條約',
      '馬關條約',
      '辛丑條約',
    ]);
  });

  test('geography figures are normalized with terrain and climate diagrams', () => {
    let figureTotal = 0;
    let terrainMaps = 0;
    let climateMaps = 0;
    const kinds = new Set<string>();
    for (const ch of chapters) {
      expect(Array.isArray(ch.figures)).toBe(true);
      expect(ch.figures.length).toBeLessThanOrEqual(8);
      for (const fig of ch.figures) {
        expect(fig.id.length).toBeGreaterThan(2);
        expect(fig.title.length).toBeGreaterThan(3);
        expect(fig.caption.length).toBeGreaterThan(10);
        kinds.add(fig.kind);
        if (fig.kind === 'terrain-profile') {
          expect(fig.parts.length).toBeGreaterThanOrEqual(2);
          for (const p of fig.parts) expect(p.height).toBeGreaterThanOrEqual(0);
          expect(fig.elevationMax).toBeGreaterThan(0);
          expect(fig.map?.land.length).toBeGreaterThan(0);
          expect(fig.map?.outlines.length).toBeGreaterThan(0);
          expect(fig.map?.labels.length).toBeGreaterThan(0);
          for (const d of fig.map?.land ?? []) expect(d.startsWith('M')).toBe(true);
          for (const d of fig.map?.outlines ?? []) expect(d.startsWith('M')).toBe(true);
          terrainMaps += 1;
        } else if (fig.kind === 'climate-map') {
          expect(fig.map.zones.length).toBeGreaterThan(0);
          for (const z of fig.map.zones) {
            expect(z.color).toMatch(/^#[0-9A-F]{6}$/);
            expect(z.paths.length).toBeGreaterThan(0);
            for (const d of z.paths) expect(d.startsWith('M')).toBe(true);
          }
          expect(fig.map.outlines.length).toBeGreaterThan(0);
          expect(fig.map.labels.length).toBeGreaterThan(0);
          climateMaps += 1;
        } else if (fig.kind === 'monsoon') {
          expect(fig.map?.land.length).toBeGreaterThan(0);
          expect(fig.map?.labels.length).toBeGreaterThan(0);
        } else if (fig.kind === 'climate-chart') {
          expect(fig.charts.length).toBeGreaterThan(0);
          for (const c of fig.charts) {
            expect(c.temp).toHaveLength(12);
            expect(c.rain).toHaveLength(12);
          }
        } else if (fig.kind === 'climate-key') {
          expect(fig.rules.length).toBeGreaterThanOrEqual(8);
        }
      }
      figureTotal += ch.figures.length;
    }
    expect(figureTotal).toBe(27);
    expect(terrainMaps).toBe(10);
    expect(climateMaps).toBe(9);
    expect(Array.from(kinds).sort()).toEqual([
      'climate-chart',
      'climate-key',
      'climate-map',
      'contour',
      'monsoon',
      'terrain-profile',
      'wind-belts',
    ]);
    const geographyChapters = chapters.filter((ch) => ch.subjectId === 'geography' && ch.figures.length > 0);
    expect(geographyChapters.length).toBe(13);
    expect(chapterMap['geography-7-1-3'].figures[0].title).toContain('臺灣地形');
    const taiwanTerrain = chapterMap['geography-7-1-3'].figures[0];
    if (taiwanTerrain.kind === 'terrain-profile') {
      expect(taiwanTerrain.map?.leaders?.length).toBeGreaterThanOrEqual(10);
      expect(taiwanTerrain.map?.labels.some((l) => l.text === '中央山脈')).toBe(true);
      expect(taiwanTerrain.map?.mountains.length).toBeGreaterThanOrEqual(3);
    }
    const weather = chapterMap['geography-7-1-5'];
    expect(weather.figures.map((f) => f.kind)).toEqual([
      'wind-belts',
      'monsoon',
      'climate-key',
      'climate-chart',
      'climate-chart',
    ]);
    const chinaClimate = chapterMap['geography-8-1-2'].figures[0];
    expect(chinaClimate.kind).toBe('climate-map');
    if (chinaClimate.kind === 'climate-map') {
      const labels = chinaClimate.map.zones.map((z) => z.label);
      expect(labels).toContain('副熱帶季風');
      expect(labels).toContain('溫帶季風');
      expect(labels).toContain('高地氣候');
      expect(chinaClimate.map.labels.some((l) => l.text === '秦嶺—淮河')).toBe(true);
    }

    const normalized = normalizeFigures([
      null,
      { kind: 'terrain-profile', title: 'bad' },
      {
        kind: 'terrain-profile',
        id: 'demo',
        title: ' 示範地形 ',
        caption: ' 說明 ',
        parts: [{ label: '山', height: 1.5 }, { label: '海', height: -2 }],
      },
      { kind: 'climate-chart', title: 'bad chart', charts: [{ name: 'x', temp: [1], rain: [] }] },
      {
        kind: 'climate-key',
        title: 'key',
        rules: [{ name: '熱帶雨林', color: 'bad', criteria: '高溫', pattern: '多雨' }],
      },
    ]);
    expect(normalized).toHaveLength(2);
    expect(normalized[0]).toMatchObject({
      id: 'demo',
      title: '示範地形',
      caption: '說明',
      parts: [{ label: '山', height: 1 }, { label: '海', height: 0 }],
    });
    expect(normalized[1].kind).toBe('climate-key');
    if (normalized[1].kind === 'climate-key') {
      expect(normalized[1].rules[0].color).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(normalizeFigures(null)).toEqual([]);

    const mapped = normalizeFigures([
      {
        kind: 'terrain-profile',
        id: 'mapped',
        title: '地形圖',
        caption: '詳細地形圖',
        parts: [{ label: '山', height: 1 }, { label: '海', height: 0 }],
        elevationMax: 3952,
        map: {
          land: ['M0 0 L10 10 Z', 'bad'],
          outlines: ['M1 1 L5 5'],
          leaders: ['M2 2 L6 4'],
          labels: [{ text: ' 中央山脈 ', x: 10.04, y: 20.06, size: 99, anchor: 'start', tone: 'accent' }],
        },
      },
      {
        kind: 'climate-map',
        id: 'cmap',
        title: '氣候圖',
        caption: '詳細氣候圖',
        map: {
          zones: [{ label: '高地氣候', color: '#A89F91', paths: ['M0 0 L5 5 Z'] }],
          labels: [{ text: '青藏高原', x: 4, y: 6 }],
        },
      },
    ]);
    expect(mapped).toHaveLength(2);
    if (mapped[0].kind === 'terrain-profile') {
      expect(mapped[0].elevationMax).toBe(3952);
      expect(mapped[0].map?.land).toEqual(['M0 0 L10 10 Z']);
      expect(mapped[0].map?.leaders).toEqual(['M2 2 L6 4']);
      expect(mapped[0].map?.labels[0]).toMatchObject({
        text: '中央山脈',
        x: 10,
        y: 20.1,
        size: 14,
        anchor: 'start',
        tone: 'accent',
      });
    }
    if (mapped[1].kind === 'climate-map') {
      expect(mapped[1].map.zones[0].color).toBe('#A89F91');
      expect(mapped[1].map.labels[0].text).toBe('青藏高原');
    }
  });

  test('volumes cover every chapter and match known counts', () => {
    const counts = VOL_KEYS.map((k) => volChapters[k].length);
    expect(counts).toEqual([37, 39, 38, 38, 41, 29]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(222);
    expect(VOLS.length).toBe(6);
    expect(QUIZ_KEYS).toEqual(['A', 'B', 'C', 'D']);
  });

  test('subject chapter counts', () => {
    const counts = Object.fromEntries(subjects.map((s) => [s.id, s.count]));
    expect(counts).toEqual({
      chinese: 30,
      english: 30,
      math: 24,
      history: 34,
      geography: 33,
      civics: 33,
      biology: 11,
      physicochem: 17,
      geoscience: 10,
    });
    expect(subjectMap.biology.vols['7-1'].length).toBeGreaterThan(0);
    expect(subjectMap.biology.vols['7-2'].length).toBeGreaterThan(0);
    expect(subjectMap.biology.vols['8-1'].length).toBe(0);
    expect(subjectMap.geoscience.vols['9-1'].length + subjectMap.geoscience.vols['9-2'].length).toBe(10);
    expect(subjectMap.physicochem.vols['7-1'].length).toBe(0);
  });

  test('constants', () => {
    expect(STORAGE_KEY).toBe('capreview.state.v1');
    expect(APP_VERSION).toBe('1.5.1');
    expect(APP_VERSION).toBe(appConfig.expo.version);
    expect(VOL_LABEL['7-1']).toBe('七上');
    expect(VOL_LABEL['9-2']).toBe('九下');
    expect(MODE_LABEL).toEqual({ practice: '練習模式', mock: '模擬模式' });
    expect(DOMAINS.length).toBe(4);
    expect(Object.keys(SHORT_NAME).length).toBe(9);
    expect(COUNT_OPTIONS).toEqual([5, 10, 15, 20]);
    expect(SEARCH_SUGGESTIONS).toEqual(['絕對值', '文言文', '現在完成式', '板塊', '酸鹼', '公民參與', '程式設計', '體適能', '會考']);
  });
});

describe('dates & formatting', () => {
  test('exam countdown uses the third Saturday of May', () => {
    expect(examInfo(NOW)).toEqual({ days: 143, text: '5 月 15 日（六）' });
    const examDay = new Date(2027, 4, 15, 8, 0, 0);
    expect(examInfo(examDay).days).toBe(0);
    const after = new Date(2027, 4, 16, 8, 0, 0);
    expect(examInfo(after)).toEqual({ days: 370, text: '5 月 20 日（六）' });
    const nextYear = new Date(2027, 0, 1);
    expect(examInfo(nextYear).days).toBe(134);
  });

  test('greeting by hour', () => {
    const at = (h: number) => greetingFor(new Date(2026, 11, 23, h, 0, 0));
    expect(at(0)).toBe('夜深了');
    expect(at(4)).toBe('夜深了');
    expect(at(5)).toBe('早安');
    expect(at(10)).toBe('早安');
    expect(at(11)).toBe('午安');
    expect(at(12)).toBe('午安');
    expect(at(13)).toBe('午後好');
    expect(at(17)).toBe('午後好');
    expect(at(18)).toBe('晚安');
    expect(at(23)).toBe('晚安');
  });

  test('duration / clock / datetime formatting', () => {
    expect(fmtDuration(0)).toBe('0 秒');
    expect(fmtDuration(45)).toBe('45 秒');
    expect(fmtDuration(65)).toBe('1 分 05 秒');
    expect(fmtDuration(600)).toBe('10 分 00 秒');
    expect(fmtDuration(3661)).toBe('1 小時 1 分');
    expect(fmtDuration(-5)).toBe('0 秒');
    expect(fmtClock(0)).toBe('00:00');
    expect(fmtClock(65)).toBe('01:05');
    expect(fmtClock(3600)).toBe('60:00');
    expect(fmtClock(-2)).toBe('00:00');
    expect(fmtDateTime(new Date(2026, 11, 23, 9, 5).getTime())).toBe('12/23 09:05');
  });
});

describe('daily tasks, streak & progress', () => {
  test('visiting a chapter marks it studied and counts once per day', () => {
    const ch = chapters[0];
    let s = visitChapterIn(base(), ch.id, NOW);
    expect(s.studied[ch.id]).toBe(NOW.getTime());
    expect(s.lastChapter).toBe(ch.id);
    expect(s.daily.read).toBe(1);
    expect(s.daily.chapters[ch.id]).toBe(1);
    expect(s.streak).toEqual({ current: 1, best: 1, lastDay: '2026-12-23' });
    expect(activeStreak(s, NOW)).toBe(1);
    expect(s.days['2026-12-23']).toEqual({ read: 1, answered: 0 });

    const before = s.studied[ch.id];
    s = visitChapterIn(s, ch.id, new Date(2026, 11, 23, 20, 0, 0));
    expect(s.studied[ch.id]).toBe(before);
    expect(s.daily.read).toBe(1);
    expect(s.daily.chapters[ch.id]).toBe(1);
    expect(s.days['2026-12-23'].read).toBe(2);
  });

  test('unknown chapter is ignored', () => {
    const s = base();
    expect(visitChapterIn(s, 'nope', NOW)).toBe(s);
  });

  test('streak increments on consecutive days and resets after a gap', () => {
    let s = visitChapterIn(base(), chapters[0].id, NOW);
    s = visitChapterIn(s, chapters[1].id, DAY2);
    expect(s.streak).toEqual({ current: 2, best: 2, lastDay: '2026-12-24' });
    // Third day missed: active streak still counts yesterday on the 25th? lastDay is 24th -> active on 25th.
    expect(activeStreak(s, DAY3)).toBe(2);
    // On the 26th the streak is stale.
    expect(activeStreak(s, new Date(2026, 11, 26, 9, 0, 0))).toBe(0);
    // Activity on the 26th restarts at 1 but keeps the best.
    s = visitChapterIn(s, chapters[2].id, new Date(2026, 11, 26, 9, 0, 0));
    expect(s.streak).toEqual({ current: 1, best: 2, lastDay: '2026-12-26' });
  });

  test('daily tasks progress', () => {
    let s = base();
    expect(dailyTasks(s, NOW)).toEqual([
      { key: 'read', label: '複習 1 章', done: false, text: '讀一章重點' },
      { key: 'answer', label: '練習 5 題', done: false, text: '0 / 5 題' },
      { key: 'quiz', label: '完成 1 回測驗', done: false, text: '交卷即完成' },
    ]);
    s = visitChapterIn(s, chapters[0].id, NOW);
    for (let i = 0; i < 5; i++) s = answer(s, chapters[0].quiz[0].id, 0, true);
    const tasks = dailyTasks(s, NOW);
    expect(tasks[0]).toEqual({ key: 'read', label: '複習 1 章', done: true, text: '已完成' });
    expect(tasks[1].done).toBe(true);
    expect(tasks[1].text).toBe('5 / 5 題');
    expect(tasks[2].done).toBe(false);
  });

  test('daily state resets on a new day', () => {
    let s = visitChapterIn(base(), chapters[0].id, NOW);
    expect(s.daily.read).toBe(1);
    s = withDaily(s, DAY2);
    expect(s.daily.date).toBe('2026-12-24');
    expect(s.daily.read).toBe(0);
    expect(s.daily.chapters).toEqual({});
    expect(getDaily(s, DAY2).date).toBe('2026-12-24');
    expect(getDaily(s, NOW).date).toBe('2026-12-23');
    expect(getDaily(s, NOW).read).toBe(0);
  });

  test('every task done', () => {
    let s = visitChapterIn(base(), chapters[0].id, NOW);
    for (let i = 0; i < 5; i++) s = answer(s, chapters[0].quiz[i % 2].id, 0, true);
    s = { ...s, daily: { ...s.daily, quizzes: 1 } };
    expect(dailyTasks(s, NOW).every((t) => t.done)).toBe(true);
    expect(dailyTasks(s, NOW)[2]).toEqual({ key: 'quiz', label: '完成 1 回測驗', done: true, text: '已完成' });
  });

  test('mergeLoadedState tolerates missing or corrupt data', () => {
    expect(mergeLoadedState(null)).toEqual(defaultState());
    expect(mergeLoadedState('oops')).toEqual(defaultState());
    const partial = mergeLoadedState({ studied: { 'chinese-7-1-1': 5 }, streak: { current: 3 }, bookmarks: null, history: 'x' });
    expect(partial.studied['chinese-7-1-1']).toBe(5);
    expect(partial.streak.current).toBe(3);
    expect(partial.streak.best).toBe(0);
    expect(partial.bookmarks).toEqual({});
    expect(partial.history).toEqual([]);
    expect(partial.wrong).toEqual({});
    expect(partial.session).toBeNull();
    const badSession = mergeLoadedState({ session: { items: 'nope' } });
    expect(badSession.session).toBeNull();
  });
});

describe('answers, wrongbook & mastery', () => {
  const [q1, q2] = chapters[0].quiz;

  test('wrong answers enter the wrongbook, correct answers clear it and bump fixed', () => {
    let s = base();
    s = answer(s, q1.id, 1, false);
    expect(s.wrong[q1.id]).toEqual({ wrongCount: 1, lastWrongAt: NOW.getTime(), chosen: 1 });
    expect(s.qstats[q1.id]).toEqual({ ok: false, right: 0, wrong: 1 });
    expect(s.daily.answered).toBe(1);
    expect(s.daily.fixed).toBe(0);

    // Second wrong answer increases the counter and keeps the latest chosen option.
    const later = new Date(NOW.getTime() + 5000);
    s = answer(s, q1.id, 2, false, later);
    expect(s.wrong[q1.id]).toEqual({ wrongCount: 2, lastWrongAt: later.getTime(), chosen: 2 });
    expect(s.qstats[q1.id]).toEqual({ ok: false, right: 0, wrong: 2 });

    // A correct answer removes it from the wrongbook and counts as fixed.
    s = answer(s, q1.id, 0, true);
    expect(s.wrong[q1.id]).toBeUndefined();
    expect(s.qstats[q1.id]).toEqual({ ok: true, right: 1, wrong: 2 });
    expect(s.daily.fixed).toBe(1);
    expect(s.daily.answered).toBe(3);

    // Getting it wrong again puts it back with a fresh counter.
    s = answer(s, q1.id, 3, false);
    expect(s.wrong[q1.id].wrongCount).toBe(1);
    expect(s.daily.fixed).toBe(1);
  });

  test('correct answer on a never-wrong question does not bump fixed', () => {
    const s = answer(base(), q1.id, 0, true);
    expect(s.wrong[q1.id]).toBeUndefined();
    expect(s.daily.fixed).toBe(0);
    expect(s.qstats[q1.id]).toEqual({ ok: true, right: 1, wrong: 0 });
  });

  test('unknown quiz id is ignored', () => {
    const s = base();
    expect(answer(s, 'nope-q1', 0, true)).toBe(s);
  });

  test('chapter mastery and subject mastery', () => {
    let s = base();
    expect(chapterMastery(s, chapters[0])).toBeNull();
    s = answer(s, q1.id, 0, true);
    expect(chapterMastery(s, chapters[0])).toBe(25);
    s = answer(s, q2.id, 0, true);
    expect(chapterMastery(s, chapters[0])).toBe(50);
    s = answer(s, q1.id, 1, false);
    expect(chapterMastery(s, chapters[0])).toBe(25);
    s = answer(s, q1.id, 0, true);
    for (const q of chapters[0].quiz.slice(2)) s = answer(s, q.id, 0, true);
    expect(chapterMastery(s, chapters[0])).toBe(100);

    const subj = subjectMap.chinese;
    // One mastered chapter out of 30.
    expect(courseMastery(s, subj)).toBe(Math.round(100 / 30));
    expect(masteredCount(s, subj.chapters)).toBe(1);
    expect(masteredCount(s, chapters)).toBe(1);
    expect(studiedCount(s, subj.chapters)).toBe(0);
    s = visitChapterIn(s, chapters[0].id, NOW);
    expect(studiedCount(s, subj.chapters)).toBe(1);
    expect(studiedCount(s, volChapters['7-1'])).toBe(1);
    expect(overallAnswered(s)).toEqual({ right: 5, total: 6 });
  });

  test('sorted wrong ids put the most recent first', () => {
    let s = base();
    const [a, b, c] = chapters.slice(0, 3).map((ch) => ch.quiz[0].id);
    s = answer(s, b, 0, false, new Date(NOW.getTime() + 2000));
    s = answer(s, a, 0, false, new Date(NOW.getTime() + 1000));
    s = answer(s, c, 0, false, new Date(NOW.getTime() + 3000));
    expect(sortedWrongIds(s)).toEqual([c, b, a]);
    s = answer(s, c, 0, true);
    expect(sortedWrongIds(s)).toEqual([b, a]);
  });

  test('sorted bookmark ids put the newest first', () => {
    const s = base();
    s.bookmarks = { [chapters[0].id]: 100, [chapters[1].id]: 300, [chapters[2].id]: 200, bogus: 999 };
    expect(sortedBookmarkIds(s)).toEqual([chapters[1].id, chapters[2].id, chapters[0].id]);
  });
});

describe('quiz selection', () => {
  const sel0: QuizSelection = { mode: 'practice', vols: VOL_KEYS.slice(), subjects: subjects.map((s) => s.id), count: 10 };

  test('toggleVolume cycles 全部 → 單選 → 多選 → 全部', () => {
    let sel = toggleVolume(sel0, '7-1');
    expect(sel.vols).toEqual(['7-1']);
    sel = toggleVolume(sel, '7-2');
    expect(sel.vols).toEqual(['7-1', '7-2']);
    sel = toggleVolume(sel, '7-1');
    expect(sel.vols).toEqual(['7-2']);
    sel = toggleVolume(sel, '7-2');
    expect(sel.vols).toEqual(VOL_KEYS);
    expect(toggleVolume(sel, '9-2').vols).toEqual(['9-2']);
  });

  test('toggleSubject cycles 全部 → 單選 → 多選 → 全部', () => {
    const all = subjects.map((s) => s.id);
    let sel = toggleSubject(sel0, 'math');
    expect(sel.subjects).toEqual(['math']);
    sel = toggleSubject(sel, 'english');
    expect(sel.subjects).toEqual(['math', 'english']);
    sel = toggleSubject(sel, 'math');
    expect(sel.subjects).toEqual(['english']);
    sel = toggleSubject(sel, 'english');
    expect(sel.subjects).toEqual(all);
    expect(toggleSubject(sel, 'chinese').subjects).toEqual(['chinese']);
  });

  test('quizzesIn filters by volume and subject', () => {
    expect(quizzesIn([], []).length).toBe(888);
    expect(quizzesIn(null, null).length).toBe(888);
    expect(quizzesIn(['7-1'], []).length).toBe(148);
    expect(quizzesIn([], ['chinese']).length).toBe(120);
    expect(quizzesIn(['7-1'], ['chinese']).length).toBe(20);
    expect(quizzesIn(['9-2'], ['biology']).length).toBe(0);
    expect(quizzesIn(['8-1', '8-2', '9-1', '9-2'], ['physicochem']).length).toBe(68);
    expect(quizzesIn(['9-1', '9-2'], ['physicochem']).length).toBe(24);
  });

  test('effectiveCount clamps to available pool', () => {
    expect(effectiveCount(sel0)).toEqual({ avail: 888, effective: 10 });
    const small: QuizSelection = { ...sel0, vols: ['7-1'], subjects: ['chinese'], count: 20 };
    expect(effectiveCount(small)).toEqual({ avail: 20, effective: 20 });
    const subjectOnly: QuizSelection = { ...sel0, subjects: ['chinese'], count: 20 };
    expect(effectiveCount(subjectOnly)).toEqual({ avail: 120, effective: 20 });
    const none: QuizSelection = { ...sel0, vols: ['9-2'], subjects: ['biology'], count: 20 };
    expect(effectiveCount(none)).toEqual({ avail: 0, effective: 0 });
  });

  test('scope labels', () => {
    expect(scopeLabelOf([], [])).toBe('全冊別・全科目');
    expect(scopeLabelOf(null, null)).toBe('全冊別・全科目');
    expect(scopeLabelOf(VOL_KEYS, subjects.map((s) => s.id))).toBe('全冊別・全科目');
    expect(scopeLabelOf(['7-1'], [])).toBe('七上・全科目');
    expect(scopeLabelOf([], ['chinese'])).toBe('全冊別・國語文');
    expect(scopeLabelOf(['7-1', '7-2'], ['math', 'english'])).toBe('2 個冊別・2 科');
    expect(scopeLabelOf(['7-1'], ['math', 'english'])).toBe('七上・2 科');
  });
});

describe('shuffled explanation option labels', () => {
  const reverse = [3, 2, 1, 0];
  const rotate = [1, 2, 3, 0];

  test('remaps option references in explanations to the displayed option order', () => {
    expect(remapExplanationLetters('故選 A。B 錯，C、D 都不對。', reverse)).toBe(
      '故選 D。C 錯，B、A 都不對。',
    );
    expect(remapExplanationLetters('答案為 B。A 錯，C 錯，D 也錯。', reverse)).toBe(
      '答案為 C。D 錯，B 錯，A 也錯。',
    );
    expect(remapExplanationLetters('A「立即」、C「即可」、D「招之即來」', reverse)).toBe(
      'D「立即」、B「即可」、A「招之即來」',
    );
    expect(remapExplanationLetters('（A）可行（B）不可行（C）部分（D）以上皆非', rotate)).toBe(
      '（D）可行（A）不可行（B）部分（C）以上皆非',
    );
    expect(remapExplanationLetters('A節能可減少需求，C開拓來源，D發展綠能。B則維持減產。', reverse)).toBe(
      'D節能可減少需求，B開拓來源，A發展綠能。C則維持減產。',
    );
    expect(remapExplanationLetters('A 多了 papayas，B 多了 bananas，D 則是 bananas。', reverse)).toBe(
      'D 多了 papayas，C 多了 bananas，A 則是 bananas。',
    );
    expect(remapExplanationLetters('A（能看到別人的優點）、B（從不準時）都不合。', reverse)).toBe(
      'D（能看到別人的優點）、C（從不準時）都不合。',
    );
    expect(remapExplanationLetters('選項 A、B 都正確，選項 C、D 都錯。', rotate)).toBe(
      '選項 D、A 都正確，選項 B、C 都錯。',
    );
  });

  test('leaves math/geometry labels and units untouched', () => {
    const unchanged = [
      'D = 4² − 4 × 1 × 4 = 0，表示重根，所以 x = −2。',
      '平行四邊形鄰角互補，∠B = 180° − 70° = 110°。',
      '∠A + ∠B + ∠C + ∠D = 360°。',
      '依 P = F/A，壓力較大。',
      '位移 = 60 公尺（由 A 指向 C）。',
      'C 落在 AB 上，D 為斜邊 AC 中點。',
      'D 稱 Z 為電子，D 在射線 BC 上。',
      'C 在 M 與 B 之間。',
      'B 走 180°：BC + CD = 91°。',
      '液化石由丙烷 C₃H₈ 與丁烷 C₄H₁₀ 組成。',
      '過 A、B、C 三點；A 沿 B、C 方向走 180°。',
      'E 是 A 的對點、F 是 B 的對點。',
      '依題目給的 2 A 與 3 A 電流關係。',
      '溫度為 60°C。（50°C 是直接平均。）',
      '維生素 A 的功能。',
    ];
    for (const text of unchanged) {
      expect(remapExplanationLetters(text, reverse)).toBe(text);
      expect(remapExplanationLetters(text, rotate)).toBe(text);
    }
  });

  test('identity or malformed order returns the explanation unchanged', () => {
    const explanation = '故選 A。B 錯，C 也錯。';
    expect(remapExplanationLetters(explanation, [0, 1, 2, 3])).toBe(explanation);
    expect(remapExplanationLetters(explanation, null)).toBe(explanation);
    expect(remapExplanationLetters(explanation, [0, 1, 1, 2])).toBe(explanation);
    expect(remapExplanationLetters('', reverse)).toBe('');
  });
});

describe('sessions & answering', () => {
  test('shuffle returns a permutation and is deterministic with a seeded rng', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const a = shuffle(input, seeded(7));
    const b = shuffle(input, seeded(7));
    expect(a).toEqual(b);
    expect(a.slice().sort((x, y) => x - y)).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('createSession builds shuffled items and returns null for an empty pool', () => {
    const state = base();
    expect(createSession(state, { mode: 'practice', vols: ['9-2'], subjectIds: ['biology'], now: NOW })).toBeNull();
    const explicit = chapters[0].quiz.map((q) => q.id);
    const s = createSession(state, {
      mode: 'practice',
      vols: ['7-1'],
      subjectIds: ['chinese'],
      count: explicit.length,
      explicitIds: explicit,
      now: NOW,
      rng: seeded(42),
    })!;
    expect(s.id).toBe(`q${NOW.getTime()}`);
    expect(s.scopeLabel).toBe('七上・國語文');
    expect(s.items.length).toBe(explicit.length);
    expect(s.items.map((it) => it.quizId).sort()).toEqual(explicit.slice().sort());
    for (const it of s.items) {
      expect(it.order.slice().sort((x, y) => x - y)).toEqual([0, 1, 2, 3]);
      expect(it.chosen).toBeNull();
      expect(it.correct).toBeNull();
      expect(it.recorded).toBe(false);
    }
    expect(s.startedAt).toBe(NOW.getTime());
    expect(s.finished).toBe(false);
    expect(s.recordId).toBeNull();
    expect(s.index).toBe(0);

    // explicit count samples that many unique ids; omitted count uses the whole pool
    const bySubject = createSession(state, { mode: 'mock', subjectIds: ['math'], count: 10, now: NOW, rng: seeded(1) })!;
    expect(bySubject.items.length).toBe(10);
    expect(new Set(bySubject.items.map((it) => it.quizId)).size).toBe(10);
    expect(bySubject.scopeLabel).toBe('全冊別・數學');
    const whole = createSession(state, { mode: 'mock', subjectIds: ['math'], now: NOW, rng: seeded(1) })!;
    expect(whole.items.length).toBe(96);

    // label override and pool smaller than requested count
    const tiny = createSession(state, {
      mode: 'practice',
      count: 10,
      explicitIds: explicit,
      label: '錯題複習',
      now: NOW,
      rng: seeded(2),
    })!;
    expect(tiny.items.length).toBe(4);
    expect(tiny.scopeLabel).toBe('錯題複習');
  });

  test('practice mode records immediately using the original option index', () => {
    const q = chapters[0].quiz[0];
    const wrong = (q.answer + 1) % 4;
    const s = createSession(base(), {
      mode: 'practice',
      explicitIds: [q.id],
      now: NOW,
      rng: () => 0.5,
    })!;
    const order = s.items[0].order;
    const displayWrong = order.indexOf(wrong);
    let state: AppState = { ...base(), session: s };

    state = applyPick(state, displayWrong, NOW);
    const item = state.session!.items[0];
    expect(item.chosen).toBe(wrong);
    expect(item.correct).toBe(false);
    expect(item.recorded).toBe(true);
    expect(state.wrong[q.id]).toBeDefined();
    expect(state.daily.answered).toBe(1);

    // Further picks are ignored after the answer is recorded.
    const frozen = applyPick(state, order.indexOf(q.answer), NOW);
    expect(frozen).toBe(state);

    // Invalid display indexes are ignored too.
    expect(applyPick(state, 9, NOW)).toBe(state);
    expect(applyPick(state, -1, NOW)).toBe(state);
    expect(applyPick({ ...state, session: null }, 0, NOW).session).toBeNull();
  });

  test('practice mode pick correct then finish creates a history record', () => {
    const [q1, q2] = chapters[0].quiz;
    const s = createSession(base(), { mode: 'practice', explicitIds: [q1.id, q2.id], now: NOW, rng: seeded(9) })!;
    let state: AppState = { ...base(), session: s };

    // Move without answering is blocked.
    expect(advanceSession(state, NOW)).toEqual({ state, recordId: null });

    // Answer first question correctly.
    const d1 = state.session!.items[0].order.indexOf(quizMap[state.session!.items[0].quizId].answer);
    state = applyPick(state, d1, new Date(NOW.getTime() + 1000));
    let adv = advanceSession(state, new Date(NOW.getTime() + 2000));
    expect(adv.recordId).toBeNull();
    state = adv.state;
    expect(state.session!.index).toBe(1);
    expect(state.history.length).toBe(0);

    // Answer second question wrong.
    const q2item = state.session!.items[1];
    const q2real = quizMap[q2item.quizId];
    const d2 = q2item.order.indexOf((q2real.answer + 2) % 4);
    state = applyPick(state, d2, new Date(NOW.getTime() + 5000));
    // In practice mode the answer already recorded the second question.
    expect(state.daily.answered).toBe(2);
    expect(Object.keys(state.wrong).length).toBe(1);

    adv = advanceSession(state, new Date(NOW.getTime() + 12000));
    state = adv.state;
    expect(adv.recordId).toBe(`r${NOW.getTime() + 12000}`);
    expect(state.session!.finished).toBe(true);
    expect(state.session!.recordId).toBe(adv.recordId);
    expect(state.daily.quizzes).toBe(1);
    expect(state.daily.answered).toBe(2);
    expect(state.history.length).toBe(1);
    const rec = state.history[0];
    expect(rec.id).toBe(adv.recordId);
    expect(rec.mode).toBe('practice');
    expect(rec.total).toBe(2);
    expect(rec.correct).toBe(1);
    expect(rec.durationSec).toBe(12);
    expect(rec.scopeLabel).toBe('全冊別・全科目');
    expect(rec.count).toBe(2);
    expect(rec.wrong.length).toBe(1);
    expect(rec.wrong[0].q).toBe(q2real.id);
    expect(rec.wrong[0].chosen).toBe((q2real.answer + 2) % 4);
    // The two questions are the chapter pair in some shuffled order.
    expect(state.session!.items.map((it) => it.quizId).sort()).toEqual([q1.id, q2.id].sort());
    // Finishing again does nothing.
    expect(advanceSession(state, NOW)).toEqual({ state, recordId: null });
  });

  test('mock mode defers recording until submit and counts unanswered as wrong', () => {
    const ids = chapters.slice(0, 3).map((ch) => ch.quiz[0].id);
    const s = createSession(base(), { mode: 'mock', explicitIds: ids, now: NOW, rng: seeded(11) })!;
    let state: AppState = { ...base(), session: s };

    // Pick an option on question 1: nothing is recorded yet.
    const q1 = quizMap[state.session!.items[0].quizId];
    const d1 = state.session!.items[0].order.indexOf(q1.answer);
    state = applyPick(state, d1, NOW);
    expect(state.session!.items[0].chosen).toBe(q1.answer);
    expect(state.session!.items[0].recorded).toBe(false);
    expect(state.daily.answered).toBe(0);
    expect(Object.keys(state.wrong).length).toBe(0);
    expect(state.qstats).toEqual({});

    // Changing the pick before moving on is allowed in mock mode.
    const other = state.session!.items[0].order.indexOf((q1.answer + 1) % 4);
    state = applyPick(state, other, NOW);
    expect(state.session!.items[0].chosen).toBe((q1.answer + 1) % 4);
    // Switch back to the correct answer for the rest of the test.
    state = applyPick(state, d1, NOW);

    let adv = advanceSession(state, new Date(NOW.getTime() + 3000));
    state = adv.state;
    expect(adv.recordId).toBeNull();
    expect(state.session!.index).toBe(1);
    expect(state.daily.answered).toBe(0);
    expect(state.history.length).toBe(0);

    // Question 2: do not pick. Advancing must be blocked.
    expect(advanceSession(state, NOW)).toEqual({ state, recordId: null });

    // Answer question 2 wrong, leave question 3 blank.
    const q2item = state.session!.items[1];
    const q2 = quizMap[q2item.quizId];
    const wrongDisplay = q2item.order.indexOf((q2.answer + 3) % 4);
    state = applyPick(state, wrongDisplay, NOW);
    adv = advanceSession(state, new Date(NOW.getTime() + 6000));
    state = adv.state;
    expect(adv.recordId).toBeNull();
    expect(state.session!.index).toBe(2);

    // Last question skipped: must still be answered to submit.
    expect(advanceSession(state, NOW)).toEqual({ state, recordId: null });

    // Jump to the last item state by directly marking? No: answer q3 correctly then submit.
    const q3item = state.session!.items[2];
    const q3 = quizMap[q3item.quizId];
    state = applyPick(state, q3item.order.indexOf(q3.answer), NOW);
    adv = advanceSession(state, new Date(NOW.getTime() + 9000));
    state = adv.state;
    expect(adv.recordId).toBe(`r${NOW.getTime() + 9000}`);
    expect(state.session!.finished).toBe(true);
    expect(state.history.length).toBe(1);
    const rec = state.history[0];
    expect(rec.mode).toBe('mock');
    expect(rec.total).toBe(3);
    expect(rec.correct).toBe(2);
    expect(rec.wrong.length).toBe(1);
    expect(rec.wrong[0].q).toBe(q2.id);
    expect(rec.wrong[0].chosen).toBe((q2.answer + 3) % 4);
    expect(state.daily.answered).toBe(3);
    expect(state.daily.quizzes).toBe(1);
    expect(Object.keys(state.wrong)).toEqual([q2.id]);
    expect(state.session!.items.every((it) => it.recorded)).toBe(true);
    expect(state.session!.items[1].correct).toBe(false);
    expect(state.session!.items[0].correct).toBe(true);
    expect(state.session!.items[2].correct).toBe(true);
  });

  test('mock submit leaves a skipped question as unanswered (null) in the record', () => {
    // A restored session can be sitting on the last question while an earlier
    // one was left blank. Submitting must record that blank as unanswered; it
    // counts against the score but is not added to the wrongbook (same as the
    // original web app).
    const ids = chapters.slice(0, 2).map((ch) => ch.quiz[1].id);
    const s = createSession(base(), { mode: 'mock', explicitIds: ids, now: NOW, rng: seeded(3) })!;
    const qa = quizMap[s.items[0].quizId];
    const qb = quizMap[s.items[1].quizId];
    const state: AppState = {
      ...base(),
      session: {
        ...s,
        index: 1,
        items: [
          { ...s.items[0], chosen: null, correct: null, recorded: false },
          { ...s.items[1], chosen: qb.answer, correct: null, recorded: false },
        ],
      },
    };
    const now = new Date(NOW.getTime() + 4000);
    const adv = advanceSession(state, now);
    expect(adv.recordId).toBe(`r${now.getTime()}`);
    const next = adv.state;
    expect(next.session!.items[0]).toMatchObject({ chosen: null, correct: null, recorded: true });
    expect(next.session!.items[1]).toMatchObject({ chosen: qb.answer, correct: true, recorded: true });
    expect(next.wrong[qa.id]).toBeUndefined();
    expect(next.qstats[qa.id]).toBeUndefined();
    expect(next.qstats[qb.id]).toEqual({ ok: true, right: 1, wrong: 0 });
    // Only the answered question counts toward 練習 5 題.
    expect(next.daily.answered).toBe(1);
    expect(next.history[0].correct).toBe(1);
    expect(next.history[0].total).toBe(2);
    expect(next.history[0].wrong).toEqual([{ q: qa.id, chosen: null }]);
  });

  test('history is capped at 60 records, newest first', () => {
    let state = base();
    const qid = chapters[0].quiz[0].id;
    for (let i = 0; i < 65; i++) {
      const t = new Date(NOW.getTime() + i * 100000);
      const s = createSession(state, { mode: 'practice', explicitIds: [qid], now: t, rng: seeded(i + 1) })!;
      state = { ...state, session: s };
      const q = quizMap[qid];
      state = applyPick(state, state.session!.items[0].order.indexOf(q.answer), t);
      const adv = advanceSession(state, new Date(t.getTime() + 500));
      expect(adv.recordId).toBeTruthy();
      state = adv.state;
    }
    expect(state.history.length).toBe(60);
    expect(state.history[0].ts).toBeGreaterThan(state.history[59].ts);
    expect(state.history[0].id).toBe(`r${NOW.getTime() + 64 * 100000 + 500}`);
    expect(state.daily.quizzes).toBe(65);
  });

  test('quizzesIn pool used by createSession matches count option behaviour', () => {
    const state = base();
    // 七上國文 only has 20 questions, so asking for 30 is clamped to 20.
    const s = createSession(state, { mode: 'practice', vols: ['7-1'], subjectIds: ['chinese'], count: 30, now: NOW, rng: seeded(5) })!;
    expect(s.items.length).toBe(20);
    expect(s.count).toBe(20);
    expect(effectiveCount({ mode: 'practice', vols: ['7-1'], subjects: ['chinese'], count: 30 })).toEqual({ avail: 20, effective: 20 });
    const allIds = new Set(quizzesIn(['7-1'], ['chinese']));
    expect(s.items.every((it) => allIds.has(it.quizId))).toBe(true);
    expect(new Set(s.items.map((it) => it.quizId)).size).toBe(20);
    // 20 is allowed once a second volume is added.
    const s2 = createSession(state, { mode: 'practice', vols: ['7-1', '7-2'], subjectIds: ['chinese'], count: 20, now: NOW, rng: seeded(5) })!;
    expect(s2.items.length).toBe(20);
  });
});

describe('search', () => {
  test('tokenizeQuery lowercases and splits on whitespace', () => {
    expect(tokenizeQuery('  絕對值   數線 ')).toEqual(['絕對值', '數線']);
    expect(tokenizeQuery('English  Now ')).toEqual(['english', 'now']);
    expect(tokenizeQuery('   ')).toEqual([]);
  });

  test('search requires every token (AND) and ranks title/subtitle/keyword hits higher', () => {
    const results = doSearch('絕對值');
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(40);
    for (let i = 1; i < results.length; i++) expect(results[i - 1].score).toBeGreaterThanOrEqual(results[i].score);
    expect(results[0].score).toBe(3);
    // The top hit mentions the term in title/subtitle/keywords.
    const head = `${results[0].ch.title} ${results[0].ch.subtitle} ${results[0].ch.keywords.join(' ')}`;
    expect(head).toContain('絕對值');

    const multi = doSearch('絕對值 數線');
    expect(multi.length).toBeGreaterThan(0);
    for (const { ch } of multi) {
      const hay = JSON.stringify(ch).toLowerCase();
      expect(hay.includes('絕對值')).toBe(true);
      expect(hay.includes('數線')).toBe(true);
    }
    // AND narrows the result set.
    expect(multi.length).toBeLessThanOrEqual(results.length);
    expect(doSearch('')).toEqual([]);
    expect(doSearch('   ')).toEqual([]);
    expect(doSearch('這個字串一定不存在xyzzy')).toEqual([]);
  });

  test('search also matches chapter details and comparison tables', () => {
    const results = doSearch('庚子後新政');
    expect(results.length).toBeGreaterThan(0);
    const ids = results.map((r) => r.ch.id);
    expect(ids).toContain('history-8-1-6');
    const reforms = doSearch('清末三大改革對照表');
    expect(reforms.map((r) => r.ch.id)).toContain('history-8-1-6');
    const snippet = searchSnippet(results[0].ch, ['庚子後新政']);
    expect(snippet.length).toBeGreaterThan(0);
    // Figure titles, captions and climate-key criteria are searchable too.
    expect(doSearch('三級階梯').map((r) => r.ch.id)).toContain('geography-8-1-1');
    expect(doSearch('三級階梯地形剖面').map((r) => r.ch.id)).toContain('geography-8-1-1');
    expect(doSearch('熱帶莽原').map((r) => r.ch.id)).toContain('geography-7-1-5');
    expect(doSearch('最暖月').map((r) => r.ch.id)).toContain('geography-7-1-5');
    const figureSearch = doSearch('氣候判別');
    expect(figureSearch.length).toBeGreaterThan(0);
    expect(figureSearch[0].ch.figures.length).toBeGreaterThan(0);
  });

  test('search caps results at 40 and scores only title/subtitle/keywords', () => {
    // A very common single character appears in many chapters.
    const common = doSearch('的');
    expect(common.length).toBe(40);
    for (const r of common) {
      const head = `${r.ch.title} ${r.ch.subtitle} ${r.ch.keywords.join(' ')}`.toLowerCase();
      let score = 0;
      if (head.includes('的')) score += 3;
      expect(r.score).toBe(score);
    }
  });

  test('English search is case-insensitive', () => {
    const lower = doSearch('english');
    const upper = doSearch('ENGLISH');
    const mixed = doSearch('English');
    expect(lower.length).toBeGreaterThan(0);
    expect(upper.map((r) => r.ch.id)).toEqual(lower.map((r) => r.ch.id));
    expect(mixed.map((r) => r.ch.id)).toEqual(lower.map((r) => r.ch.id));
  });

  test('snippet centres on the first hit with ellipses', () => {
    const ch = chapters.find((c) => c.keywords.includes('絕對值') || c.title.includes('絕對值'))!;
    const tokens = ['絕對值'];
    const snippet = searchSnippet(ch, tokens);
    expect(snippet).toContain('絕對值');
    expect(snippet.length).toBeLessThanOrEqual(28 + 62 + 2);
    if (snippet.startsWith('…')) expect(snippet.startsWith('…')).toBe(true);
    // No token found: falls back to the summary.
    expect(searchSnippet(ch, ['zzzz'])).toBe(ch.summary);
  });

  test('snippet trims with both ellipses when the hit is deep inside a long paragraph', () => {
    const long = '甲'.repeat(50) + '目標' + '乙'.repeat(100);
    const ch = { ...chapters[0], summary: long, points: [], tip: '', pitfall: '' };
    const snip = searchSnippet(ch, ['目標']);
    expect(snip.startsWith('…')).toBe(true);
    expect(snip.endsWith('…')).toBe(true);
    expect(snip).toBe('…' + '甲'.repeat(28) + '目標' + '乙'.repeat(60) + '…');
  });

  test('highlightSegments marks every occurrence and merges overlaps', () => {
    expect(highlightSegments('絕對值的絕對值', ['絕對值'])).toEqual([
      { text: '絕對值', hit: true },
      { text: '的', hit: false },
      { text: '絕對值', hit: true },
    ]);
    expect(highlightSegments('abcdef', ['bcd', 'cde'])).toEqual([
      { text: 'a', hit: false },
      { text: 'bcde', hit: true },
      { text: 'f', hit: false },
    ]);
    expect(highlightSegments('abc', ['x'])).toEqual([{ text: 'abc', hit: false }]);
    expect(highlightSegments('abc', [])).toEqual([{ text: 'abc', hit: false }]);
    expect(highlightSegments('', ['a'])).toEqual([]);
    expect(highlightSegments('Use English here', ['english'])).toEqual([
      { text: 'Use ', hit: false },
      { text: 'English', hit: true },
      { text: ' here', hit: false },
    ]);
  });
});
