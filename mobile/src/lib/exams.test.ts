import { describe, expect, test } from 'bun:test';

import { chapterMap, chapters } from './core';
import { EXAM_IMAGE_MAP } from './examImageMap';
import {
  EXAM_ANSWER_KEYS,
  EXAM_SUBJECTS,
  EXAM_YEARS,
  chapterExamCount,
  examByChapter,
  examDisplayNote,
  examImage,
  examImageLabel,
  examPaper,
  examPapers,
  examQuestionMap,
  examQuestionSelfContained,
  examQuestions,
  questionHasImages,
  questionHasOwnImage,
} from './exams';

const SUBJECT_RE = '(chinese|english|math|social|natural)';
const PASSAGE_KEY_RE = new RegExp(`^\\d{3}-${SUBJECT_RE}-g\\d+-\\d+-p\\d+$`);
const QUESTION_KEY_RE = new RegExp(`^\\d{3}-${SUBJECT_RE}-\\d+-(full|fig)$`);
const PAGE_103_KEY_RE = new RegExp(`^103-${SUBJECT_RE}-p\\d{2}$`);
const GARBLE_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u0400-\u06FF\u0900-\u0DFF\u0E00-\u0E7F\u1000-\u109F\u1200-\u137F\u13A0-\u13FF\u1400-\u167F\u1780-\u17FF\u1800-\u18AF\uE000-\uF8FF\u{1F000}-\u{10FFFF}]/u;

describe('exams dataset', () => {
  test('13 years, 65 papers, 2923 questions with unique ids', () => {
    expect(examQuestions.length).toBe(2923);
    expect(EXAM_YEARS).toEqual([115, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103]);
    expect(examPapers.length).toBe(65);
    expect(Object.keys(examQuestionMap).length).toBe(2923);
    expect(Object.values(EXAM_SUBJECTS)).toEqual(['國文', '英語', '數學', '社會', '自然']);
    expect(new Set(examQuestions.map((q) => q.id)).size).toBe(2923);

    for (const q of examQuestions) {
      expect(q.id).toBe(`${q.year}-${q.subject}-${q.no}`);
      expect(examQuestionMap[q.id]).toBe(q);
      expect(q.options.length).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(-1);
      expect(q.answer).toBeLessThan(4);
      expect(EXAM_ANSWER_KEYS[q.answer] ?? '-').toBeTruthy();
      expect(chapterMap[q.chapterId]).toBeDefined();
    }
  });

  test('question counts per year and per paper', () => {
    const byYear = new Map<number, number>();
    for (const q of examQuestions) byYear.set(q.year, (byYear.get(q.year) ?? 0) + 1);
    expect(Object.fromEntries(byYear)).toEqual({
      115: 214, 114: 214, 113: 214, 112: 214, 111: 214,
      110: 232, 109: 232, 108: 232, 107: 232, 106: 232,
      105: 231, 104: 230, 103: 232,
    });
    expect(examPaper(115, 'chinese')?.questions.length).toBe(42);
    expect(examPaper(115, 'chinese')?.label).toBe('國文');
    expect(examPaper(103, 'natural')?.questions.length).toBe(54);
    expect(examPaper(115, 'history')).toBeUndefined();
    for (const p of examPapers) {
      expect(p.questions.every((q) => q.year === p.year && q.subject === p.subject)).toBe(true);
      expect(p.questions.length).toBeGreaterThan(0);
    }
  });

  test('chapter coverage: 217 chapters, counts add up', () => {
    const covered = Object.keys(examByChapter).filter((id) => chapterMap[id]);
    expect(covered.length).toBe(217);
    expect(covered.length).toBeLessThanOrEqual(chapters.length);
    const total = Object.values(examByChapter).reduce((n, list) => n + list.length, 0);
    expect(total).toBe(2923);
    for (const id of covered) expect(chapterExamCount(id)).toBe(examByChapter[id].length);
    expect(chapterExamCount('nope')).toBe(0);
  });
});

describe('exam images', () => {
  test('every referenced image key exists in the cloud map with positive size and relative file', () => {
    const used = new Set<string>();
    for (const q of examQuestions) {
      for (const key of [...q.images, ...q.passageImages]) {
        used.add(key);
        const asset = EXAM_IMAGE_MAP[key];
        expect(asset).toBeDefined();
        expect(asset.w).toBeGreaterThan(0);
        expect(asset.h).toBeGreaterThan(0);
        expect(asset.file).toMatch(/^(exams-atlas\/atlas-\d{3}\.webp|exams\/103-[a-z]+-p\d+\.png)$/);
        expect(examImage(key)).toBe(asset);
      }
    }
    // Every cloud image file is actually referenced by at least one question.
    expect(used.size).toBe(Object.keys(EXAM_IMAGE_MAP).length);
    expect(used.size).toBe(1748);
  });

  test('images are packed into atlases and referenced by cloud file names (no bundled requires)', () => {
    const entries = Object.entries(EXAM_IMAGE_MAP);
    const cropped = entries.filter(([key]) => !key.startsWith('103-'));
    const standalone = entries.filter(([key]) => key.startsWith('103-'));
    expect(cropped.length).toBe(1688);
    expect(standalone.length).toBe(60);

    // Every 104–115 image is an atlas crop; every 103 page is a standalone scan.
    for (const [key, a] of cropped) {
      expect(a.crop).toBeDefined();
      const c = a.crop!;
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x + a.w).toBeLessThanOrEqual(c.aw);
      expect(c.y + a.h).toBeLessThanOrEqual(c.ah);
      expect(c.aw).toBe(2048);
      expect(c.ah).toBeLessThanOrEqual(2048);
      expect(c.ah).toBeGreaterThanOrEqual(a.h);
      expect(key.length).toBeGreaterThan(0);
    }
    for (const [, a] of standalone) expect(a.crop).toBeUndefined();

    // Distinct cloud files: 120 atlases + 60 standalone pages = 180.
    // None of them are require()d into the app bundle any more.
    const cloudFiles = new Set(entries.map(([, a]) => a.file));
    expect(new Set(cropped.map(([, a]) => a.file)).size).toBe(120);
    expect(cloudFiles.size).toBe(180);
    expect('src' in (entries[0][1] as unknown as Record<string, unknown>)).toBe(false);

    expect(EXAM_IMAGE_MAP['115-chinese-3-full'].crop).toBeDefined();
    expect(EXAM_IMAGE_MAP['112-social-4-fig'].crop).toBeDefined();
    expect(EXAM_IMAGE_MAP['108-english-g16-17-p4'].crop).toBeDefined();
    expect(EXAM_IMAGE_MAP['103-chinese-p02'].crop).toBeUndefined();
  });

  test('image key naming rules', () => {
    for (const q of examQuestions) {
      for (const key of q.images) {
        if (q.year === 103) {
          expect(PAGE_103_KEY_RE.test(key)).toBe(true);
          expect(key.startsWith(`103-${q.subject}-p`)).toBe(true);
        } else {
          expect(QUESTION_KEY_RE.test(key)).toBe(true);
          expect(key === `${q.id}-full` || key === `${q.id}-fig`).toBe(true);
        }
      }
      for (const key of q.passageImages) {
        if (q.year === 103) {
          // 103 groups reference the shared scanned page(s).
          expect(PAGE_103_KEY_RE.test(key)).toBe(true);
          expect(key.startsWith(`103-${q.subject}-p`)).toBe(true);
        } else {
          expect(PASSAGE_KEY_RE.test(key)).toBe(true);
          expect(key.startsWith(`${q.year}-${q.subject}-g`)).toBe(true);
        }
      }
    }
  });

  test('image coverage numbers and invariants', () => {
    const withAny = examQuestions.filter((q) => questionHasImages(q));
    const own = examQuestions.filter((q) => questionHasOwnImage(q));
    const onlyPassage = examQuestions.filter((q) => !q.images.length && q.passageImages.length);
    const ofi = examQuestions.filter((q) => q.optionsFromImage);
    const unusable = examQuestions.filter((q) => !q.usable);

    expect(withAny.length).toBe(1898);
    expect(onlyPassage.length).toBe(166);
    expect(own.length).toBe(1898 - 166);
    expect(ofi.length).toBe(437);
    expect(unusable.length).toBe(811);

    // Questions with picture options or incomplete extraction always show an original-paper crop.
    for (const q of ofi) expect(q.images.length).toBeGreaterThan(0);
    for (const q of unusable) expect(q.images.length).toBeGreaterThan(0);
    for (const q of examQuestions) expect(examQuestionSelfContained(q)).toBe(true);
  });

  test('103 scan pages cover all 232 questions', () => {
    const q103 = examQuestions.filter((q) => q.year === 103);
    expect(q103.length).toBe(232);
    for (const q of q103) {
      expect(q.images.length).toBe(1);
      expect(q.images[0]).toMatch(PAGE_103_KEY_RE);
      expect(examImageLabel(q.images[0], 'question')).toMatch(/^103 年原卷頁面（第 \d+ 頁）$/);
    }
    expect(EXAM_IMAGE_MAP['103-chinese-p02']).toMatchObject({ w: 1076, h: 1521 });
  });

  test('labels and stale notes', () => {
    expect(examImageLabel('115-chinese-3-full', 'question')).toBe('原卷題目');
    expect(examImageLabel('115-math-18-fig', 'question')).toBe('原卷圖表');
    expect(examImageLabel('108-english-g16-17-p4', 'passage')).toBe('原卷選文');
    expect(examImageLabel('103-english-p08', 'question')).toBe('103 年原卷頁面（第 8 頁）');

    const withNote = examQuestions.filter((q) => q.note);
    expect(withNote.length).toBe(811);
    for (const q of withNote) {
      expect(questionHasImages(q)).toBe(true);
      expect(examDisplayNote(q)).toBe('');
    }
    // Questions without an image keep whatever note they had (currently none).
    for (const q of examQuestions) {
      if (!questionHasImages(q)) expect(examDisplayNote(q)).toBe(q.note);
    }
    expect(examDisplayNote(examQuestionMap['115-chinese-1'])).toBe('');
    expect(examDisplayNote(examQuestionMap['115-chinese-3'])).toBe('');
  });

  test('sample questions carry the expected image fields', () => {
    const q1 = examQuestionMap['115-chinese-1'];
    expect(q1.images).toEqual([]);
    expect(q1.passageImages).toEqual([]);
    expect(q1.optionsFromImage).toBe(false);

    const q3 = examQuestionMap['115-chinese-3'];
    expect(q3.images).toEqual(['115-chinese-3-full']);
    expect(q3.optionsFromImage).toBe(true);
    expect(q3.answer).toBe(3);

    const q8 = examQuestionMap['115-chinese-8'];
    expect(q8.images).toEqual(['115-chinese-8-full']);
    expect(q8.optionsFromImage).toBe(false);
    expect(q8.usable).toBe(false);

    const q45 = examQuestionMap['115-natural-45'];
    expect(q45.images).toEqual(['115-natural-45-full']);
    expect(q45.passageImages).toEqual(['115-natural-g44-45-p13']);
    expect(q45.optionsFromImage).toBe(true);

    const fig = examQuestionMap['112-social-4'];
    expect(fig.images).toEqual(['112-social-4-fig']);
    expect(fig.optionsFromImage).toBe(false);
  });

  test('English fill-in-the-blank underscores and math radicals are restored in text', () => {
    // English 104–115: vector-drawn blank underlines are restored as ______ (109 already had literal _____).
    const blankStems = examQuestions.filter((q) => q.subject === 'english' && q.stem.includes('______'));
    expect(blankStems.length).toBe(186);
    const blankYears = [...new Set(blankStems.map((q) => q.year))].sort((a, b) => a - b);
    expect(blankYears).toEqual([104, 105, 106, 107, 108, 110, 111, 112, 113, 114, 115]);
    expect(examQuestionMap['115-english-2'].stem).toBe('Rita ______ her dogs many times a day. That’s why they’re too fat.');
    expect(examQuestionMap['115-english-1'].stem).toContain('wearing ______.');
    expect(examQuestionMap['104-english-3'].stem).toContain(', ______?');
    for (const q of blankStems) expect(q.stem.includes('\u2006')).toBe(false);
    expect(examQuestionMap['115-english-2'].options).toEqual(['feeds', 'kisses', 'walks', 'washes']);

    // Math 104–115: vector-drawn radical glyphs + overbars are restored as √ in stems/options.
    const mathRad = examQuestions.filter(
      (q) => q.subject === 'math' && q.year >= 104 && (q.stem.includes('√') || q.options.some((o) => o.includes('√'))),
    );
    expect(mathRad.length).toBe(25);
    for (let y = 104; y <= 115; y++) expect(mathRad.filter((q) => q.year === y).length).toBeGreaterThan(0);
    expect(examQuestionMap['115-math-3'].stem).toBe('若 √504 的最簡根式為 a √b，則 a + b 之值為何？');
    expect(examQuestionMap['112-math-4'].stem).toContain('√135');
    expect(examQuestionMap['112-math-4'].options).toEqual(['3 √5', '27 √5', '3 √15', '9 √15']);
    expect(examQuestionMap['114-math-8'].stem).toContain('√3');
    expect(examQuestionMap['114-math-8'].stem).toContain('√6');
    expect(examQuestionMap['104-math-8'].options[0]).toBe('√3⁸ = 3⁴');
    expect(examQuestionMap['104-math-8'].options[1]).toBe('√((−5)⁶) = (−5)³');
    // 103 is visually transcribed and already carries √.
    expect(examQuestionMap['103-math-1'].stem).toContain('√');

    // <sup>/<sub> tags from raw extraction and ^ exponents are compiled to readable text
    // (never shown literally; no ^ carets remain in any question text).
    for (const q of examQuestions) {
      for (const s of [q.stem, q.groupText, q.explain, q.note, ...q.options]) {
        expect(s.includes('<sup>')).toBe(false);
        expect(s.includes('<sub>')).toBe(false);
        expect(s.includes('</sup>')).toBe(false);
        expect(s.includes('</sub>')).toBe(false);
        expect(s.includes('^')).toBe(false);
      }
    }
    expect(examQuestionMap['115-math-7'].stem).toContain('4x² − 3x − 5');
    expect(examQuestionMap['104-math-6'].stem).toContain('(3x − 2)² + 3');
    expect(examQuestionMap['104-math-10'].stem).toContain('O₁');
    expect(examQuestionMap['115-natural-19'].stem).toContain('CH₄');
    expect(examQuestionMap['115-natural-19'].stem).toContain('CO₂');
    expect(examQuestionMap['115-natural-30'].stem).toContain('S_甲');
    // no broken-font / emoji / private-use garbage remains in any displayed text
    for (const q of examQuestions) {
      for (const s of [q.stem, q.groupText, q.explain, q.note, ...q.options]) {
        expect(GARBLE_RE.test(s)).toBe(false);
      }
    }
    expect(examQuestionMap['105-social-51'].stem).toBe('表(十五)呈現歷史上某變革的內容， ? 中最適合填入下列何者？');
    expect(examQuestionMap['105-social-51'].options).toEqual([
      '封建莊園經濟的強化',
      '科學革命思想的萌芽',
      '君權神授觀念的鞏固',
      '社會主義學說的興起',
    ]);
    expect(examQuestionMap['110-social-36'].stem).toContain('圖(十六)講解某一史事所造成的影響');
    expect(examQuestionMap['110-social-36'].options).toEqual([
      '美國獨立戰爭',
      '英國光榮革命',
      '拿破崙向外擴張',
      '俾斯麥推動國家統一',
    ]);
    expect(examQuestionMap['110-social-1'].stem).not.toMatch(GARBLE_RE);
    expect(examQuestionMap['110-social-1'].stem).toContain('小蘭的外國朋友想來臺灣進行島嶼旅遊');

    // Figure captions accidentally glued to the end of body text are stripped
    // (whole-field captions for picture options are kept as-is and harmless).
    for (const q of examQuestions) {
      for (const s of [q.stem, q.groupText, ...q.options, q.explain, q.note]) {
        const m = s.match(/(圖|表)\s*[（(]\s*[一二三四五六七八九十百零\d]+\s*[)）]\s*$/);
        if (m && m.index! > 0) expect(s.slice(0, m.index).trim()).toBe('');
      }
    }

    // Figure crops: labels / captions are kept, and stray question-body text is not dragged in.
    expect(EXAM_IMAGE_MAP['115-natural-37-fig']).toMatchObject({ w: 243, h: 179 });
    expect(EXAM_IMAGE_MAP['107-natural-9-fig']).toMatchObject({ w: 241, h: 224 });
    expect(EXAM_IMAGE_MAP['113-natural-4-fig']).toMatchObject({ w: 107, h: 176 });
    expect(EXAM_IMAGE_MAP['104-social-5-fig']).toMatchObject({ w: 266, h: 250 });
    for (const id of ['110-natural-22', '113-natural-9', '106-natural-7', '104-social-5', '107-natural-9']) {
      expect(examQuestionMap[id].images).toEqual([`${id}-fig`]);
    }

    // Image-only reading passages are kept as passage images even without extractable passage text.
    expect(examQuestionMap['108-chinese-43'].groupText).toBe('');
    expect(examQuestionMap['108-chinese-43'].passageImages).toEqual(['108-chinese-g43-44-p13']);
    expect(examQuestionMap['112-chinese-25'].passageImages).toEqual(['112-chinese-g25-26-p7']);
    // The poem image is attached to questions 25–26 (passage), no longer mislabelled as Q24's own figure.
    expect(examQuestionMap['112-chinese-24'].images).toEqual([]);

    // Explanations (解析) use the same superscript form: 2^3 → 2³, 10^-5 → 10⁻⁵, (1.025)^7 → (1.025)⁷.
    expect(examQuestionMap['115-math-3'].explain).toContain('504 = 2³ × 3² × 7');
    expect(examQuestionMap['115-math-7'].explain).toContain('(4x² − 3x − 5)');
    expect(examQuestionMap['115-math-8'].explain).toContain('4.4 × 10⁵');
    expect(examQuestionMap['115-math-17'].explain).toContain('(1.025)⁷');
    expect(examQuestionMap['115-math-18'].explain).toContain('√(13² − 12²)');
    expect(examQuestionMap['112-math-9'].explain).toContain('2ᵃ × 3ᵇ');
    expect(examQuestionMap['103-math-2'].stem).toContain('2⁵ × 7⁶ × 11⁴');
    expect(examQuestionMap['111-math-24'].groupText).toContain('4ᵏ');
    expect(examQuestionMap['111-natural-11'].stem).toContain('Iᴬ');
    expect(examQuestionMap['106-natural-29'].explain).toContain('SO4²⁻');
  });

  test('option text strips appended figure notes and next-section reading passages', () => {
    // Reported case: option D of 115-social-21 had a figure note glued to it.
    const social21 = examQuestionMap['115-social-21'];
    expect(social21.options).toEqual([
      '《臺灣府志》',
      '《熱蘭遮城日誌》',
      '《中華民國行政院公報》',
      '《臺灣總督府公文類纂》',
    ]);
    expect(social21.options[3]).not.toContain('圖(八)');
    expect(social21.options[3]).not.toContain('志：記錄');
    expect(social21.options[3]).not.toContain('類纂：');

    // Other text-option questions where option D had picked up headings / passages.
    expect(examQuestionMap['115-chinese-23'].options[3]).toBe('二者的視線推移皆是由近而遠');
    expect(examQuestionMap['114-natural-16'].options[3]).toBe('頁岩形成的時間，可能介於6～8百萬年前之間');
    expect(examQuestionMap['113-math-2'].options[3]).toBe('甲與乙垂直，甲與丙平行');
    expect(examQuestionMap['113-math-23'].options[3]).toBe('3：5');
    expect(examQuestionMap['112-chinese-24'].options[3]).toBe('杜偉長堅持移堤，導致年年發生水患');
    expect(examQuestionMap['111-chinese-25'].options[3]).toBe('肺炎、高血壓性疾病、腎臟疾病皆為當時國人十大死因');
    expect(examQuestionMap['109-natural-49'].options[3]).toBe('甲層：對流層，乙層：平流層');
    expect(examQuestionMap['107-chinese-35'].options[3]).toBe('不要用自己的常識來判斷別人，並且尊重在地的生活智慧');
    expect(examQuestionMap['106-chinese-46'].options[3]).toBe('豁達大度，不拘小節');
    expect(examQuestionMap['106-social-49'].options[3]).toBe('亞太經濟合作會議');
    expect(examQuestionMap['106-natural-50'].options[3]).toBe('3：2');
    expect(examQuestionMap['105-natural-50'].options[3]).toBe('I_乙＞I_甲＝I_丙');
    expect(examQuestionMap['104-chinese-37'].options[3]).toBe('強調電子資訊發展方向當以融入傳統書法為首要目標');

    // Image-option questions also lose the appended reading passage (their text
    // options are not displayed in quizzes, but search/export stay clean).
    expect(examQuestionMap['115-social-45'].options[3]).toBe('西北部綠洲地帶');
    expect(examQuestionMap['115-natural-41'].options[3]).toBe('F_乙＞F_丙＞F_甲');
    expect(examQuestionMap['114-math-3'].options[3]).toBe('2 和4');
    expect(examQuestionMap['114-social-48'].options[3]).toBe('透過刑事訴訟途徑維護權益');
    expect(examQuestionMap['111-social-43'].options[3]).toBe('石油輸出國家組織');
    expect(examQuestionMap['110-natural-47'].options[3]).toBe('乙烯＜碳原子＜柔珠');

    // Trailing exam footer ("14 試題結束"), English section headers and glued
    // figure notes are stripped too.
    expect(examQuestionMap['115-chinese-42'].options[3]).toBe('內舉不避親，外舉不避仇');
    expect(examQuestionMap['114-english-43'].options[3]).toBe('gave');
    expect(examQuestionMap['109-natural-54'].options[3]).toBe('');
    expect(examQuestionMap['114-english-19'].options[3]).toBe('and fallen');
    expect(examQuestionMap['115-english-19'].options[3]).toBe('am watching');
    expect(examQuestionMap['108-social-63'].options[3]).toBe('丁');
    expect(examQuestionMap['114-social-28'].options[3]).toBe('海洋能；因北大西洋暖流流經，洋流動能大');
    expect(examQuestionMap['107-social-53'].options[3]).toBe('銀行與工廠倒閉，社會經濟衰退');
    expect(examQuestionMap['111-math-4'].options[3]).toBe('300');
    expect(examQuestionMap['112-chinese-26'].options[3]).toBe('預想尚未發生的情景收束全詩');

    // Manually verified fixes for options that had diagram labels or table
    // numbers glued on (handled by OPTION_OVERRIDES in compile_exam_data.py).
    expect(examQuestionMap['110-math-4'].options).toEqual(['10', '12', '14', '16']);
    expect(examQuestionMap['110-math-25'].options[2]).toBe('甲正確，乙錯誤');
    expect(examQuestionMap['105-math-22'].options).toEqual(['兩人皆正確', '兩人皆錯誤', '甲正確，乙錯誤', '甲錯誤，乙正確']);
    expect(examQuestionMap['105-math-25'].options).toEqual(['直線 MN', '直線 EN', '直線 FN', '直線 DN']);
    expect(examQuestionMap['105-math-1'].options[3]).toBe('2x − 3y = −6');
    expect(examQuestionMap['109-natural-15'].options[3]).toBe('X 杯無沉澱，Y 杯有沉澱');
    expect(examQuestionMap['110-social-40'].options.slice(0, 2)).toEqual(['甲：美國，乙：德國', '甲：德國，乙：俄國']);
    expect(examQuestionMap['106-social-49'].options[2]).toBe('北美自由貿易區');
    expect(examQuestionMap['104-social-12'].options).toEqual(['股票', '債券', '基金', '存款']);
    expect(examQuestionMap['110-social-48'].options[0]).toBe('依法公布法律、命令');
    expect(examQuestionMap['110-social-48'].options[2]).toBe('質詢地方政府的行政官員');
    expect(examQuestionMap['110-social-48'].options[3]).toBe('提出總統、副總統彈劾案');
    expect(examQuestionMap['114-social-15'].options[0]).toBe('覺察媒體的報導內容與事實不符');
    expect(examQuestionMap['114-social-15'].options[2]).toBe('留意媒體業者是否持有特定的立場');
    expect(examQuestionMap['107-social-53'].options.slice(0, 3)).toEqual([
      '黑人奴隸獲得解放，投入工業生產',
      '政府施行福利政策，保障勞工生活',
      '國家投入大戰，青年至海外作戰',
    ]);

    // No option may still carry the exam footer; no text option may carry a
    // next-section prompt or whitespace-prefixed figure/table caption.
    const sectionRe = /請?閱讀(?:下列|以下|並)|第[一二三四五六七八九十]+部分\s*[:：]\s*題組|[一二三四五六七八九十]、題組|以下[^。：:]{0,16}(?:改寫自|選自|節錄自|摘自)/;
    const wsCaptionRe = /[\s\u2006\u00a0]+[圖表]\s*[（(]\s*[一二三四五六七八九十百零\d]+\s*[)）]/;
    const footerRe = /試題結束/;
    for (const q of examQuestions) {
      for (const opt of q.options) {
        expect(footerRe.test(opt)).toBe(false);
        if (q.optionsFromImage) continue;
        expect(sectionRe.test(opt)).toBe(false);
        expect(wsCaptionRe.test(opt)).toBe(false);
      }
    }
  });
});
