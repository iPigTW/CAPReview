/**
 * Pure curriculum index, state model and quiz logic for the CAPReview Expo app.
 *
 * Nothing in this file touches React or AsyncStorage, so every rule here can be
 * unit-tested with `bun test` and reused from the provider.
 */
import type { ExamQuestion } from './exams';
import { normalizeQuestionFigure, type QuestionFigure } from './questionFigure';

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */
export type VolKey = '7-1' | '7-2' | '8-1' | '8-2' | '9-1' | '9-2';
export type Mode = 'practice' | 'mock';

export type RawQuiz = { q: string; options: string[]; answer: number; explain: string };
export type Point = { h: string; t: string };
/** Extended explanation for a chapter's key points (深入解析). */
export type Detail = { h: string; t: string };
/** Side-by-side comparison of related concepts (觀念對照表). */
export type ComparisonTable = {
  title: string;
  headers: string[];
  rows: string[][];
};
export type TerrainProfilePart = { label: string; sub?: string; height: number };
export type MapLabel = {
  text: string;
  x: number;
  y: number;
  size?: number;
  anchor?: 'start' | 'middle' | 'end';
  tone?: 'ink' | 'muted' | 'water' | 'accent';
};
export type MapLine = { d: string; dashed?: boolean; tone?: 'boundary' | 'river' | 'accent' };
export type TerrainMapData = {
  /** Neighboring land drawn as pale context. */
  context: string[];
  /** Focus-region coastline/base land. */
  land: string[];
  mountains: string[];
  plateaus: string[];
  plains: string[];
  basins: string[];
  deserts: string[];
  rivers: string[];
  lakes: string[];
  outlines: string[];
  /** Thin leader lines connecting map labels to small features. */
  leaders?: string[];
  labels: MapLabel[];
};
export type ClimateZonePaths = { label: string; color: string; paths: string[] };
export type ClimateMapData = {
  context: string[];
  outlines: string[];
  zones: ClimateZonePaths[];
  lines: MapLine[];
  labels: MapLabel[];
};
export type MonsoonMapData = { land: string[]; labels: MapLabel[] };
export type ClimateChartData = { name: string; temp: number[]; rain: number[] };
export type ClimateKeyRule = { name: string; color: string; criteria: string; pattern: string };
type GeoFigureBase = { id: string; title: string; caption: string; notes?: string[] };
export type GeoFigure =
  | (GeoFigureBase & {
      kind: 'terrain-profile';
      parts: TerrainProfilePart[];
      elevationMax?: number;
      map?: TerrainMapData;
    })
  | (GeoFigureBase & { kind: 'contour'; variant?: 'landforms' })
  | (GeoFigureBase & { kind: 'wind-belts' })
  | (GeoFigureBase & { kind: 'monsoon'; variant: 'taiwan' | 'south-asia'; map?: MonsoonMapData })
  | (GeoFigureBase & { kind: 'climate-map'; map: ClimateMapData })
  | (GeoFigureBase & { kind: 'climate-chart'; charts: ClimateChartData[] })
  | (GeoFigureBase & { kind: 'climate-key'; rules: ClimateKeyRule[] });
export type RawChapter = {
  title: string;
  subtitle: string;
  summary: string;
  points: Point[];
  details?: Detail[];
  tables?: ComparisonTable[];
  figures?: GeoFigure[];
  tip: string;
  pitfall: string;
  keywords: string[];
  quiz: RawQuiz[];
};
export type RawSubject = {
  id: string;
  name: string;
  domain: string;
  domainLabel: string;
  icon: string;
  color: string;
  tint: string;
  tagline: string;
  description: string;
  volumes: Record<string, RawChapter[]>;
};

export type Quiz = {
  id: string;
  chapterId: string;
  subjectId: string;
  qi: number;
  q: string;
  options: string[];
  answer: number;
  explain: string;
  /** Optional structured diagram attached to a custom/AI question. */
  figure?: QuestionFigure;
};
export type Chapter = {
  id: string;
  subjectId: string;
  /** Undefined for custom chapters without a selected volume. */
  vol?: VolKey;
  volIdx: number;
  subjNum: number;
  title: string;
  subtitle: string;
  summary: string;
  points: Point[];
  details: Detail[];
  tables: ComparisonTable[];
  figures: GeoFigure[];
  tip: string;
  pitfall: string;
  keywords: string[];
  quiz: Quiz[];
  /** True when synthesized from a user-created chapter. */
  custom?: boolean;
};
export type Subject = Omit<RawSubject, 'volumes'> & {
  chapters: Chapter[];
  vols: Record<VolKey, Chapter[]>;
  count: number;
  /** True when synthesized from a user-created subject. */
  custom?: boolean;
};

export type WrongEntry = { wrongCount: number; lastWrongAt: number; chosen: number | null };
export type QStat = { ok: boolean; right: number; wrong: number };
export type Daily = {
  date: string | null;
  read: number;
  answered: number;
  quizzes: number;
  fixed: number;
  chapters: Record<string, number>;
};
export type DayStat = { read: number; answered: number };
export type HistoryRecord = {
  id: string;
  ts: number;
  mode: Mode;
  scopeLabel: string;
  total: number;
  correct: number;
  durationSec: number;
  vols: string[];
  subjectIds: string[];
  count: number;
  wrong: { q: string; chosen: number | null }[];
  /** How to rebuild the same quiz scope on "再測一次" (missing on older records). */
  retrySpec?: RetrySpec;
};
export type RetrySpec =
  | { kind: 'exam'; years: number[]; subjects: string[]; count: number }
  | { kind: 'chapter'; chapterId: string; examCount: number; customIds?: string[] }
  | { kind: 'custom'; questionIds: string[] };
export type SessionItem = {
  quizId: string;
  chosen: number | null;
  correct: boolean | null;
  recorded: boolean;
  order: number[];
};
export type Session = {
  id: string;
  mode: Mode;
  scopeLabel: string;
  vols: string[];
  subjectIds: string[];
  count: number;
  startedAt: number;
  finished: boolean;
  recordId: string | null;
  index: number;
  items: SessionItem[];
  retrySpec?: RetrySpec;
};
export type AppState = {
  v: 1;
  studied: Record<string, number>;
  qstats: Record<string, QStat>;
  wrong: Record<string, WrongEntry>;
  bookmarks: Record<string, number>;
  history: HistoryRecord[];
  days: Record<string, DayStat>;
  streak: { current: number; best: number; lastDay: string | null };
  daily: Daily;
  plan: StudyPlan;
  /** User-authored or AI-generated questions (soft-deleted entries keep `deleted: true` for sync). */
  customQuestions: CustomQuestion[];
  /** User-created subjects and chapters (soft-deleted entries keep `deleted: true` for sync). */
  customSubjects: CustomSubject[];
  customChapters: CustomChapter[];
  session: Session | null;
  lastChapter: string | null;
  settings: Record<string, unknown>;
};
export type QuizSelection = { mode: Mode; vols: VolKey[]; subjects: string[]; count: number };

/** One subject's goal on a single calendar day (at most one task per subject per day). */
export type PlanTask = { subjectId: string; chapters: number; questions: number };
/** User-authored study schedule keyed by local date `YYYY-MM-DD`. */
export type StudyPlan = { days: Record<string, PlanTask[]>; updatedAt: number };
export type PlanTaskInput = { subjectId: string; chapters: number; questions: number };
export type PlanTotals = { chapters: number; questions: number };
export type PlanProgress = { read: number; answered: number };
export type PlanCompletion = PlanTotals & {
  read: number;
  answered: number;
  pct: number;
  done: boolean;
};
/** JSON shape handed to the Android home-screen widget. */
export type WidgetPlanTask = {
  subjectId: string;
  name: string;
  shortName: string;
  color: string;
  chapters: number;
  questions: number;
};
export type StudyWidgetSnapshot = {
  v: 1;
  generatedAt: number;
  examDate: string;
  examDateMs: number;
  days: Record<string, WidgetPlanTask[]>;
  progress: { date: string; read: number; answered: number };
};

export type CustomQuestionSource = 'manual' | 'ai' | 'shared';
/** A single four-option question created by the user, an AI provider, or imported from a shared bank. */
export type CustomQuestion = {
  id: string;
  subjectId: string;
  /** Optional free-form topic / chapter range (e.g. "七上 一元一次方程式"). */
  topic: string;
  /** Local question-bank/deck name (empty = 未分類); not included when uploading/sharing. */
  bank: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  /** Optional AI-generated diagram (structured SVG primitives). */
  figure?: QuestionFigure;
  source: CustomQuestionSource;
  /** AI model label when source is 'ai'. */
  model: string;
  /** Shared pack title when source is 'shared'. */
  sourceTitle?: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};
export type CustomSubject = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  color: string;
  tint: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};
export type CustomSubjectInput = {
  id?: string;
  name: string;
  tagline?: string;
  description?: string;
  icon?: string;
  color?: string;
};
export type CustomChapter = {
  id: string;
  subjectId: string;
  /** Optional volume; custom chapters may be left unassigned. */
  vol?: VolKey;
  title: string;
  subtitle: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};
export type CustomChapterInput = {
  id?: string;
  subjectId: string;
  vol?: VolKey | '';
  title: string;
  subtitle?: string;
  content?: string;
};
export type CustomQuestionInput = {
  id?: string;
  subjectId: string;
  topic?: string;
  bank?: string;
  question: string;
  options: string[];
  answer: number;
  explanation?: string;
  figure?: QuestionFigure;
  source?: CustomQuestionSource;
  model?: string;
  sourceTitle?: string;
};

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */
export const VOLS: { key: VolKey; label: string }[] = [
  { key: '7-1', label: '七上' },
  { key: '7-2', label: '七下' },
  { key: '8-1', label: '八上' },
  { key: '8-2', label: '八下' },
  { key: '9-1', label: '九上' },
  { key: '9-2', label: '九下' },
];
export const VOL_KEYS: VolKey[] = VOLS.map((v) => v.key);
export const VOL_LABEL: Record<string, string> = Object.fromEntries(VOLS.map((v) => [v.key, v.label]));

export const DOMAINS = [
  { id: 'language', label: '語文' },
  { id: 'math', label: '數學' },
  { id: 'social', label: '社會' },
  { id: 'science', label: '自然' },
];

export const SHORT_NAME: Record<string, string> = {
  chinese: '國文',
  english: '英文',
  math: '數學',
  history: '歷史',
  geography: '地理',
  civics: '公民',
  biology: '生物',
  physicochem: '理化',
  geoscience: '地科',
};

export const MODE_LABEL: Record<Mode, string> = { practice: '練習模式', mock: '模擬模式' };
export const STORAGE_KEY = 'capreview.state.v1';
export const APP_VERSION = '1.5.1';
export const QUIZ_KEYS = ['A', 'B', 'C', 'D'];
export const CUSTOM_BANK_NAME_MAX = 60;
export const SEARCH_SUGGESTIONS = ['絕對值', '文言文', '現在完成式', '板塊', '酸鹼', '公民參與', '程式設計', '體適能', '會考'];

const OPTION_LETTERS = 'ABCD';
const MATH_SEQUENCE_CONTEXT =
  /[∠△]|共線|共圓|共點|重合|頂點|坐標|座標|射線|直線|線段|三角|四邊|圓心|半徑|切線|交於|垂直|平行|距離|等距|對稱|摺疊|旋轉|弧|方向|沿|數線|圖形|過\s*[ABCD]|[兩三四]點|[兩三四]角|角平分線/;
const MATH_PREV = /[∠△°′″]|(?:sin|cos|tan|cot|sec|csc|log|ln)\s*$/i;
const MATH_PREV_WORD =
  /(?:由|從|過|於|以|連接|連結|射線|直線|線段|弧|角|三角形|四邊形|圓|點|沿|到|至|維生素|胡蘿蔔素|維他命|激素)\s*$/;
const PREV_OPTION_KEYWORD =
  /(?:選項|答案|故選|應選|誤選|錯選|選出|選了|選到|選擇|選|故|所以|因此|正確選項|正確答案|答案為|答案應|應為|應是)\s*$/;
const FOLLOW_SKIP =
  /^\s*(?:型肝炎|大調|小調|語言|程式|為|在|落|走|稱|點|到|至|沿|往|向|位|距|離|射|處|邊|角|線|弧|面|體|型|群|族|班|組|調)/;
const FOLLOW_MATH_AFTER_SHI =
  /^\s*是\s*(?:原點|圓心|頂點|中點|交點|切點|對點|斜邊|直角|半徑|直徑|三角形|四邊形|切線|割線|弦|弧|線段|直線|射線|平面|銳角|鈍角|正三角形|等腰三角形)/;
const FOLLOW_DE_MATH = /^\s*的\s*(?:對點|對稱(?:點|軸)?|中點|坐標|座標)/;

function isCjkChar(ch: string): boolean {
  return /[\u4e00-\u9fff]/.test(ch);
}

/**
 * When quiz options are shuffled, option letters referenced in the explanation
 * ("故選 A"、"B 錯"、"（C）" ...) must follow the displayed order while leaving
 * geometry/math variable labels such as `∠B`, `D = b² − 4ac`, `由 A 指向 C`
 * and units (`2 A`, `60°C`) untouched.
 *
 * `order` maps display index -> original option index (the SessionItem.order
 * convention).
 */
export function remapExplanationLetters(explanation: string, order?: number[] | null): string {
  const text = String(explanation ?? '');
  if (!text || !order || order.length !== 4) return text;
  if (!order.every((n, i) => Number.isInteger(n) && n >= 0 && n < 4 && order.indexOf(n) === i)) return text;
  if (order.every((value, index) => value === index)) return text;

  const mapped: Record<string, string> = {};
  for (let original = 0; original < 4; original += 1) {
    const display = order.indexOf(original);
    mapped[OPTION_LETTERS[original]] = QUIZ_KEYS[display >= 0 ? display : original];
  }

  const marks: boolean[] = new Array(text.length).fill(false);
  const sequenceRe = /[ABCD](?:\s*[、,，和與或及]\s*[ABCD])+/g;
  let sequence: RegExpExecArray | null;
  while ((sequence = sequenceRe.exec(text))) {
    const start = sequence.index;
    const end = start + sequence[0].length;
    const prev = start > 0 ? text[start - 1] : '';
    const next = end < text.length ? text[end] : '';
    if (/[A-Za-z0-9_'’₀-₉⁰-⁹]/.test(prev) || /[A-Za-z0-9_'’₀-₉⁰-⁹]/.test(next)) continue;
    const context = text.slice(Math.max(0, start - 20), Math.min(text.length, end + 20));
    if (MATH_SEQUENCE_CONTEXT.test(context)) continue;
    for (let j = start; j < end; j += 1) {
      if (OPTION_LETTERS.includes(text[j])) marks[j] = true;
    }
  }

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (!OPTION_LETTERS.includes(ch) || marks[i]) continue;
    const prev = i > 0 ? text[i - 1] : '';
    const next = i + 1 < text.length ? text[i + 1] : '';
    if (/[A-Za-z0-9_'’₀-₉⁰-⁹]/.test(prev) || /[A-Za-z0-9_'’₀-₉⁰-⁹]/.test(next)) continue;
    const before = text.slice(Math.max(0, i - 40), i);
    const after = text.slice(i + 1, i + 45);
    if (MATH_PREV.test(before)) continue;
    if (/\d\s*$/.test(before)) continue;
    if (/^\s*(?:=|≈|≤|≥|<|>|\+|\*|\/|²|³|°|[′″])/.test(after)) continue;
    if (/^[（(]\s*[0-9\-−]/.test(after)) continue;
    if (/[由從過於以\/]$/.test(before.slice(-1))) continue;
    if (MATH_PREV_WORD.test(before)) continue;
    if (/[A-Z]\s*[、,，和與或及]\s*$/.test(before)) continue;
    if (/[（(]\s*$/.test(before) && /^\s*[)）]/.test(after)) {
      marks[i] = true;
      continue;
    }
    if (PREV_OPTION_KEYWORD.test(before)) {
      marks[i] = true;
      continue;
    }
    if (/^\s*[「『：:]/.test(after) || /^\.(?:\s|$)/.test(after)) {
      marks[i] = true;
      continue;
    }
    if (FOLLOW_SKIP.test(after)) continue;
    if (FOLLOW_MATH_AFTER_SHI.test(after)) continue;
    if (FOLLOW_DE_MATH.test(after)) continue;
    if (next === '（') {
      marks[i] = true;
      continue;
    }
    const stripped = after.replace(/^\s+/, '');
    if (stripped && (isCjkChar(stripped[0]) || stripped[0] === '「' || stripped[0] === '『')) {
      marks[i] = true;
    }
  }

  if (!marks.some(Boolean)) return text;
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    out += marks[i] && mapped[ch] ? mapped[ch] : ch;
  }
  return out;
}
export const COUNT_OPTIONS = [5, 10, 15, 20];
export const PLAN_MAX_CHAPTERS = 10;
export const PLAN_MAX_QUESTIONS = 100;
export const PLAN_QUESTION_STEP = 5;

/* ------------------------------------------------------------------ */
/* Curriculum index                                                   */
/* ------------------------------------------------------------------ */
export type CurriculumIndex = {
  subjects: Subject[];
  subjectMap: Record<string, Subject>;
  chapters: Chapter[];
  chapterMap: Record<string, Chapter>;
  quizMap: Record<string, Quiz>;
  volChapters: Record<VolKey, Chapter[]>;
  totalChapters: number;
  totalQuizzes: number;
};

const FIGURE_FALLBACK_COLOR = '#8FC9B8';

function cleanFigureText(value: unknown, max = 160): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function cleanFigureColor(value: unknown, fallback = FIGURE_FALLBACK_COLOR): string {
  const text = cleanFigureText(value, 20);
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text.toUpperCase() : fallback;
}

function cleanFigureNotes(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const notes = value
    .map((item) => cleanFigureText(item, 220))
    .filter(Boolean)
    .slice(0, 6);
  return notes.length ? notes : undefined;
}

function cleanMapPaths(value: unknown, max = 400): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const d = item.trim();
    if (!d || !d.startsWith('M')) continue;
    out.push(d.slice(0, 60000));
    if (out.length >= max) break;
  }
  return out;
}

function cleanMapLabels(value: unknown, max = 40): MapLabel[] {
  if (!Array.isArray(value)) return [];
  const out: MapLabel[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const text = cleanFigureText(item.text, 30);
    const x = Number(item.x);
    const y = Number(item.y);
    if (!text || !Number.isFinite(x) || !Number.isFinite(y)) continue;
    const size = Number(item.size);
    const anchor = item.anchor === 'start' || item.anchor === 'end' ? item.anchor : 'middle';
    const tone = item.tone === 'muted' || item.tone === 'water' || item.tone === 'accent' ? item.tone : 'ink';
    out.push({
      text,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      size: Number.isFinite(size) && size > 0 ? Math.min(14, Math.max(5, size)) : 7.5,
      anchor,
      tone,
    });
    if (out.length >= max) break;
  }
  return out;
}

function cleanMapLines(value: unknown, max = 20): MapLine[] {
  if (!Array.isArray(value)) return [];
  const out: MapLine[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const d = typeof item.d === 'string' ? item.d.trim() : '';
    if (!d || !d.startsWith('M')) continue;
    const tone = item.tone === 'river' || item.tone === 'accent' ? item.tone : 'boundary';
    out.push({ d: d.slice(0, 30000), ...(item.dashed === true ? { dashed: true } : {}), tone });
    if (out.length >= max) break;
  }
  return out;
}

function normalizeTerrainMap(raw: unknown): TerrainMapData | undefined {
  if (!isRecord(raw)) return undefined;
  const map: TerrainMapData = {
    context: cleanMapPaths(raw.context),
    land: cleanMapPaths(raw.land),
    mountains: cleanMapPaths(raw.mountains, 300),
    plateaus: cleanMapPaths(raw.plateaus, 200),
    plains: cleanMapPaths(raw.plains, 200),
    basins: cleanMapPaths(raw.basins, 200),
    deserts: cleanMapPaths(raw.deserts, 200),
    rivers: cleanMapPaths(raw.rivers, 300),
    lakes: cleanMapPaths(raw.lakes, 200),
    outlines: cleanMapPaths(raw.outlines, 300),
    leaders: cleanMapPaths(raw.leaders, 80),
    labels: cleanMapLabels(raw.labels, 30),
  };
  return map.land.length || map.context.length || map.labels.length ? map : undefined;
}

function normalizeClimateMap(raw: unknown): ClimateMapData | null {
  if (!isRecord(raw)) return null;
  const zones: ClimateZonePaths[] = [];
  if (Array.isArray(raw.zones)) {
    for (const z of raw.zones) {
      if (!isRecord(z)) continue;
      const label = cleanFigureText(z.label, 30);
      const paths = cleanMapPaths(z.paths, 250);
      if (!label || !paths.length) continue;
      zones.push({ label, color: cleanFigureColor(z.color, PASTEL_FIGURE_COLORS[zones.length % PASTEL_FIGURE_COLORS.length]), paths });
      if (zones.length >= 12) break;
    }
  }
  const map: ClimateMapData = {
    context: cleanMapPaths(raw.context),
    outlines: cleanMapPaths(raw.outlines),
    zones,
    lines: cleanMapLines(raw.lines),
    labels: cleanMapLabels(raw.labels, 30),
  };
  return map.zones.length || map.context.length ? map : null;
}

function normalizeMonsoonMap(raw: unknown): MonsoonMapData | undefined {
  if (!isRecord(raw)) return undefined;
  const map: MonsoonMapData = {
    land: cleanMapPaths(raw.land, 120),
    labels: cleanMapLabels(raw.labels, 12),
  };
  return map.land.length ? map : undefined;
}

const PASTEL_FIGURE_COLORS = ['#2F9E8F', '#5FB39C', '#F2A65A', '#E8C170', '#86C06A', '#6FA8DC', '#B8A7D9'];

/** Tolerant parser for optional geography figure data stored in curriculum.json. */
export function normalizeFigures(raw: unknown): GeoFigure[] {
  if (!Array.isArray(raw)) return [];
  const out: GeoFigure[] = [];
  for (let index = 0; index < raw.length && out.length < 8; index += 1) {
    const item = raw[index];
    if (!isRecord(item)) continue;
    const kind = cleanFigureText(item.kind, 30);
    const title = cleanFigureText(item.title, 80);
    const caption = cleanFigureText(item.caption, 260);
    if (!title) continue;
    const base = {
      id: cleanFigureText(item.id, 60) || `figure-${index + 1}`,
      title,
      caption,
      notes: cleanFigureNotes(item.notes),
    };
    let fig: GeoFigure | null = null;
    if (kind === 'terrain-profile') {
      const parts: TerrainProfilePart[] = Array.isArray(item.parts)
        ? item.parts
            .map((p): TerrainProfilePart | null => {
              if (!isRecord(p)) return null;
              const label = cleanFigureText(p.label, 30);
              if (!label) return null;
              const rawHeight = Number(p.height);
              const height = Number.isFinite(rawHeight) ? Math.min(1, Math.max(0, rawHeight)) : 0;
              const sub = cleanFigureText(p.sub, 50);
              return { label, ...(sub ? { sub } : {}), height };
            })
            .filter((p): p is TerrainProfilePart => !!p)
            .slice(0, 8)
        : [];
      if (parts.length >= 2) {
        const rawMax = Number(item.elevationMax);
        const elevationMax = Number.isFinite(rawMax) && rawMax > 0 ? Math.min(9000, rawMax) : undefined;
        const map = normalizeTerrainMap(item.map);
        fig = {
          ...base,
          kind,
          parts,
          ...(elevationMax ? { elevationMax } : {}),
          ...(map ? { map } : {}),
        };
      }
    } else if (kind === 'contour') {
      fig = { ...base, kind, variant: 'landforms' };
    } else if (kind === 'wind-belts') {
      fig = { ...base, kind };
    } else if (kind === 'monsoon') {
      const variant = item.variant === 'south-asia' ? 'south-asia' : 'taiwan';
      const map = normalizeMonsoonMap(item.map);
      fig = { ...base, kind, variant, ...(map ? { map } : {}) };
    } else if (kind === 'climate-map') {
      const map = normalizeClimateMap(item.map);
      if (map) fig = { ...base, kind, map };
    } else if (kind === 'climate-chart') {
      const charts: ClimateChartData[] = Array.isArray(item.charts)
        ? item.charts
            .map((c): ClimateChartData | null => {
              if (!isRecord(c)) return null;
              const name = cleanFigureText(c.name, 40);
              const temp = Array.isArray(c.temp) ? c.temp.map(Number) : [];
              const rain = Array.isArray(c.rain) ? c.rain.map(Number) : [];
              if (!name || temp.length !== 12 || rain.length !== 12) return null;
              if (!temp.every(Number.isFinite) || !rain.every((n) => Number.isFinite(n) && n >= 0)) return null;
              return { name, temp, rain };
            })
            .filter((c): c is ClimateChartData => !!c)
            .slice(0, 4)
        : [];
      if (charts.length) fig = { ...base, kind, charts };
    } else if (kind === 'climate-key') {
      const rules: ClimateKeyRule[] = Array.isArray(item.rules)
        ? item.rules
            .map((r, ri): ClimateKeyRule | null => {
              if (!isRecord(r)) return null;
              const name = cleanFigureText(r.name, 40);
              const criteria = cleanFigureText(r.criteria, 120);
              const pattern = cleanFigureText(r.pattern, 140);
              if (!name || !criteria || !pattern) return null;
              return {
                name,
                color: cleanFigureColor(r.color, ['#2F9E8F', '#F4D35E', '#F2A65A', '#6FA8DC'][ri % 4]),
                criteria,
                pattern,
              };
            })
            .filter((r): r is ClimateKeyRule => !!r)
            .slice(0, 12)
        : [];
      if (rules.length) fig = { ...base, kind, rules };
    }
    if (fig) {
      if (out.some((existing) => existing.id === fig!.id)) {
        fig = { ...fig, id: `${fig.id}-${index + 1}` };
      }
      out.push(fig);
    }
  }
  return out;
}

export function geoFigureSearchText(fig: GeoFigure): string {
  const extra: string[] = [fig.title, fig.caption, ...(fig.notes ?? [])];
  if (fig.kind === 'terrain-profile') {
    for (const p of fig.parts) extra.push(p.label, p.sub ?? '');
    if (fig.map) for (const l of fig.map.labels) extra.push(l.text);
  } else if (fig.kind === 'climate-map') {
    for (const z of fig.map.zones) extra.push(z.label);
    for (const l of fig.map.labels) extra.push(l.text);
  } else if (fig.kind === 'monsoon') {
    if (fig.map) for (const l of fig.map.labels) extra.push(l.text);
  } else if (fig.kind === 'climate-chart') {
    for (const c of fig.charts) extra.push(c.name);
  } else if (fig.kind === 'climate-key') {
    for (const r of fig.rules) extra.push(r.name, r.criteria, r.pattern);
  }
  return extra.join(' ');
}

export function buildIndex(raw: RawSubject[]): CurriculumIndex {
  const subjects: Subject[] = [];
  const subjectMap: Record<string, Subject> = {};
  const chapters: Chapter[] = [];
  const chapterMap: Record<string, Chapter> = {};
  const quizMap: Record<string, Quiz> = {};
  const volChapters = Object.fromEntries(VOL_KEYS.map((k) => [k, [] as Chapter[]])) as Record<VolKey, Chapter[]>;

  for (const rawSubject of raw) {
    const vols = Object.fromEntries(VOL_KEYS.map((k) => [k, [] as Chapter[]])) as Record<VolKey, Chapter[]>;
    const subjectChapters: Chapter[] = [];
    let subjNum = 0;

    for (const vk of VOL_KEYS) {
      const list = rawSubject.volumes?.[vk] ?? [];
      list.forEach((rc, idx) => {
        subjNum += 1;
        const id = `${rawSubject.id}-${vk}-${idx + 1}`;
        const quiz: Quiz[] = rc.quiz.map((rq, qi) => {
          const item: Quiz = {
            id: `${id}-q${qi + 1}`,
            chapterId: id,
            subjectId: rawSubject.id,
            qi,
            q: rq.q,
            options: rq.options.slice(),
            answer: rq.answer,
            explain: rq.explain,
          };
          quizMap[item.id] = item;
          return item;
        });
        const ch: Chapter = {
          id,
          subjectId: rawSubject.id,
          vol: vk,
          volIdx: idx + 1,
          subjNum,
          title: rc.title,
          subtitle: rc.subtitle,
          summary: rc.summary,
          points: rc.points.map((p) => ({ h: p.h, t: p.t })),
          details: (rc.details ?? []).map((d) => ({ h: d.h, t: d.t })),
          tables: (rc.tables ?? []).map((tb) => ({
            title: tb.title,
            headers: tb.headers.slice(),
            rows: tb.rows.map((r) => r.slice()),
          })),
          figures: normalizeFigures(rc.figures),
          tip: rc.tip,
          pitfall: rc.pitfall,
          keywords: rc.keywords.slice(),
          quiz,
        };
        vols[vk].push(ch);
        subjectChapters.push(ch);
        chapters.push(ch);
        chapterMap[id] = ch;
        volChapters[vk].push(ch);
      });
    }

    const { volumes: _volumes, ...meta } = rawSubject;
    const subject: Subject = { ...meta, chapters: subjectChapters, vols, count: subjectChapters.length };
    subjects.push(subject);
    subjectMap[subject.id] = subject;
  }

  return {
    subjects,
    subjectMap,
    chapters,
    chapterMap,
    quizMap,
    volChapters,
    totalChapters: chapters.length,
    totalQuizzes: Object.keys(quizMap).length,
  };
}

// Live curriculum index. Hydrated once at app startup from the cloud bank
// (or by test-preload.ts from the canonical JSON files in tests).
export const subjects: Subject[] = [];
export const subjectMap: Record<string, Subject> = {};
export const chapters: Chapter[] = [];
export const chapterMap: Record<string, Chapter> = {};
export const quizMap: Record<string, Quiz> = {};
export const volChapters = Object.fromEntries(VOL_KEYS.map((k) => [k, [] as Chapter[]])) as Record<VolKey, Chapter[]>;
export let totalChapters = 0;
export let totalQuizzes = 0;

export const curriculum: CurriculumIndex = {
  subjects,
  subjectMap,
  chapters,
  chapterMap,
  quizMap,
  volChapters,
  totalChapters: 0,
  totalQuizzes: 0,
};

let baseCurriculumIndex: CurriculumIndex | null = null;
let customCurriculumOverlay: { subjects: CustomSubject[]; chapters: CustomChapter[] } = {
  subjects: [],
  chapters: [],
};

/** Replace the live curriculum index in place (keeps exported array/object identities). */
function writeLiveCurriculumIndex(index: CurriculumIndex): void {
  subjects.splice(0, subjects.length, ...index.subjects);
  for (const key of Object.keys(subjectMap)) delete subjectMap[key];
  Object.assign(subjectMap, index.subjectMap);
  chapters.splice(0, chapters.length, ...index.chapters);
  for (const key of Object.keys(chapterMap)) delete chapterMap[key];
  Object.assign(chapterMap, index.chapterMap);
  for (const key of Object.keys(quizMap)) delete quizMap[key];
  Object.assign(quizMap, index.quizMap);
  for (const key of VOL_KEYS) {
    volChapters[key].splice(0, volChapters[key].length, ...index.volChapters[key]);
  }
  totalChapters = index.totalChapters;
  totalQuizzes = index.totalQuizzes;
  curriculum.totalChapters = index.totalChapters;
  curriculum.totalQuizzes = index.totalQuizzes;
}

/**
 * Replace the live curriculum index in place (keeps exported array/object
 * identities). Any active user-created subjects/chapters are re-applied on top
 * of the freshly loaded cloud bank.
 */
export function hydrateCurriculum(raw: RawSubject[]): CurriculumIndex {
  const base = buildIndex(raw);
  baseCurriculumIndex = base;
  const merged = buildMergedCustomIndex(base, customCurriculumOverlay.subjects, customCurriculumOverlay.chapters);
  writeLiveCurriculumIndex(merged);
  return merged;
}

/**
 * Apply (or clear) user-created subjects/chapters on top of the last hydrated
 * cloud curriculum. Called by the store before committing state changes.
 */
export function applyCustomCurriculum(
  customSubjects: CustomSubject[] | undefined | null,
  customChapters: CustomChapter[] | undefined | null,
): void {
  customCurriculumOverlay = {
    subjects: normalizeCustomSubjects(customSubjects),
    chapters: normalizeCustomChapters(customChapters),
  };
  if (!baseCurriculumIndex) return;
  const merged = buildMergedCustomIndex(
    baseCurriculumIndex,
    customCurriculumOverlay.subjects,
    customCurriculumOverlay.chapters,
  );
  writeLiveCurriculumIndex(merged);
}

/* ------------------------------------------------------------------ */
/* Past-exam question bank adapter                                    */
/* ------------------------------------------------------------------ */

/**
 * Exam questions share the same quiz engine as chapter quizzes. The adapter
 * gives each exam question a stable `subjectId` (from its mapped chapter) so
 * stats, wrongbook, history and result screens can treat both banks uniformly.
 * `quizMap` / `totalQuizzes` still describe only the 888 chapter quiz questions.
 */
const examBankMap: Record<string, Quiz> = {};
const customBankMap: Record<string, Quiz> = {};

/** Rebuild the exam-question adapter after the cloud exam bank is hydrated. */
export function hydrateExamBankForCore(examQuestions: ExamQuestion[]): void {
  for (const key of Object.keys(examBankMap)) delete examBankMap[key];
  for (const eq of examQuestions) {
    const ch = chapterMap[eq.chapterId];
    const fallbackSubject = eq.subject === 'social' ? 'civics' : eq.subject === 'natural' ? 'biology' : eq.subject;
    examBankMap[eq.id] = {
      id: eq.id,
      chapterId: eq.chapterId,
      subjectId: ch?.subjectId ?? fallbackSubject,
      qi: eq.no - 1,
      q: eq.stem,
      options: [0, 1, 2, 3].map((i) => eq.options[i] ?? ''),
      answer: eq.answer,
      explain: eq.explain,
    };
  }
}

export function customQuizId(questionId: string): string {
  return `custom-${questionId}`;
}

function customQuestionToQuiz(q: CustomQuestion): Quiz {
  return {
    id: customQuizId(q.id),
    chapterId: '',
    subjectId: q.subjectId,
    qi: 0,
    q: q.question,
    options: q.options.slice(),
    answer: q.answer,
    explain: q.explanation,
    ...(q.figure ? { figure: q.figure } : {}),
  };
}

/** Keep the global custom-question lookup in sync with the store state. */
export function setCustomQuestionRuntime(list: CustomQuestion[] | null | undefined): void {
  for (const key of Object.keys(customBankMap)) delete customBankMap[key];
  for (const q of list ?? []) {
    if (!q.deleted) customBankMap[customQuizId(q.id)] = customQuestionToQuiz(q);
  }
}

/** Look up a chapter quiz, past-exam question, or custom question by id. */
export function bankQuestion(
  id: string,
  state?: Pick<AppState, 'customQuestions'>,
): Quiz | undefined {
  const direct = quizMap[id] ?? examBankMap[id] ?? customBankMap[id];
  if (direct) return direct;
  if (state && id.startsWith('custom-')) {
    const cid = id.slice('custom-'.length);
    const found = state.customQuestions?.find((q) => q.id === cid && !q.deleted);
    if (found) return customQuestionToQuiz(found);
  }
  return undefined;
}

/** True when the id belongs to the past-exam question bank. */
export function isExamQuestionId(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(examBankMap, id);
}

/* ------------------------------------------------------------------ */
/* Defaults & persisted state                                         */
/* ------------------------------------------------------------------ */
export function defaultState(): AppState {
  return {
    v: 1,
    studied: {},
    qstats: {},
    wrong: {},
    bookmarks: {},
    history: [],
    days: {},
    streak: { current: 0, best: 0, lastDay: null },
    daily: { date: null, read: 0, answered: 0, quizzes: 0, fixed: 0, chapters: {} },
    plan: defaultStudyPlan(),
    customQuestions: [],
    customSubjects: [],
    customChapters: [],
    session: null,
    lastChapter: null,
    settings: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Merge a JSON blob loaded from storage with defaults (old/partial data is tolerated). */
export function mergeLoadedState(raw: unknown): AppState {
  const base = defaultState();
  if (!isRecord(raw)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const key of Object.keys(base)) {
    const value = raw[key];
    if (value !== undefined && value !== null) out[key] = value;
  }
  const streakRaw = isRecord(out.streak) ? out.streak : {};
  out.streak = { ...base.streak, ...streakRaw };
  const dailyRaw = isRecord(out.daily) ? out.daily : {};
  out.daily = {
    ...base.daily,
    ...dailyRaw,
    chapters: isRecord(dailyRaw.chapters) ? dailyRaw.chapters : {},
  };
  if (!isRecord(out.studied)) out.studied = {};
  if (!isRecord(out.qstats)) out.qstats = {};
  if (!isRecord(out.wrong)) out.wrong = {};
  if (!isRecord(out.bookmarks)) out.bookmarks = {};
  if (!isRecord(out.days)) out.days = {};
  out.plan = normalizeStudyPlan(out.plan);
  out.customQuestions = normalizeCustomQuestions(out.customQuestions);
  out.customSubjects = normalizeCustomSubjects(out.customSubjects);
  out.customChapters = normalizeCustomChapters(out.customChapters);
  if (!isRecord(out.settings)) out.settings = {};
  if (!Array.isArray(out.history)) out.history = [];
  const session = out.session;
  if (session && (!isRecord(session) || !Array.isArray((session as { items?: unknown }).items))) out.session = null;
  return out as unknown as AppState;
}

/* ------------------------------------------------------------------ */
/* Formatting & dates                                                 */
/* ------------------------------------------------------------------ */
export function pad2(n: number): string {
  return (n < 10 ? '0' : '') + n;
}
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
export function todayKey(now: Date = new Date()): string {
  return dateKey(now);
}
export function yesterdayKey(now: Date = new Date()): string {
  return dateKey(new Date(now.getTime() - 86400000));
}
export function weekdayLabel(now: Date): string {
  return ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
}
export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h} 小時 ${m % 60} 分`;
  }
  if (m > 0) return `${m} 分 ${pad2(r)} 秒`;
  return `${r} 秒`;
}
export function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
}
export function fmtDateTime(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
export function greetingFor(now: Date): string {
  const hour = now.getHours();
  if (hour < 5) return '夜深了';
  if (hour < 11) return '早安';
  if (hour < 13) return '午安';
  if (hour < 18) return '午後好';
  return '晚安';
}

/** 國中教育會考：每年 5 月第三個週六；當天已過就取隔年（local midnight）。 */
export function nextExamDate(now: Date = new Date()): Date {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thirdSat = (year: number) => {
    const d = new Date(year, 4, 1);
    const add = (6 - d.getDay() + 7) % 7;
    d.setDate(1 + add + 14);
    return d;
  };
  let exam = thirdSat(today.getFullYear());
  if (today > exam) exam = thirdSat(today.getFullYear() + 1);
  return exam;
}

export function examInfo(now: Date = new Date()): { days: number; text: string } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = nextExamDate(now);
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  const wk = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return { days, text: `${d.getMonth() + 1} 月 ${d.getDate()} 日（${wk}）` };
}

/* ------------------------------------------------------------------ */
/* Daily tasks, streak & progress                                     */
/* ------------------------------------------------------------------ */
export function freshDaily(today: string | null = null): Daily {
  return { date: today, read: 0, answered: 0, quizzes: 0, fixed: 0, chapters: {} };
}

/** Return a state whose `daily` belongs to `now`'s local date. */
export function withDaily(state: AppState, now: Date = new Date()): AppState {
  const today = todayKey(now);
  if (state.daily && state.daily.date === today && state.daily.chapters) return state;
  return { ...state, daily: freshDaily(today) };
}

export function getDaily(state: AppState, now: Date = new Date()): Daily {
  const today = todayKey(now);
  return state.daily && state.daily.date === today && state.daily.chapters ? state.daily : freshDaily(today);
}

function touchStreakState(state: AppState, now: Date): AppState {
  const today = todayKey(now);
  if (state.streak.lastDay === today) return state;
  const current = state.streak.lastDay === yesterdayKey(now) ? (state.streak.current || 0) + 1 : 1;
  const best = Math.max(current, state.streak.best || 0);
  return { ...state, streak: { current, best, lastDay: today } };
}

export function activeStreak(state: AppState, now: Date = new Date()): number {
  const last = state.streak.lastDay;
  if (last === todayKey(now) || last === yesterdayKey(now)) return state.streak.current || 0;
  return 0;
}

export function dailyTasks(state: AppState, now: Date = new Date()) {
  const d = getDaily(state, now);
  return [
    { key: 'read', label: '複習 1 章', done: d.read >= 1, text: d.read >= 1 ? '已完成' : '讀一章重點' },
    { key: 'answer', label: '練習 5 題', done: d.answered >= 5, text: `${Math.min(d.answered, 5)} / 5 題` },
    { key: 'quiz', label: '完成 1 回測驗', done: d.quizzes >= 1, text: d.quizzes >= 1 ? '已完成' : '交卷即完成' },
  ];
}

/* ------------------------------------------------------------------ */
/* Custom study plan                                                  */
/* ------------------------------------------------------------------ */
export function defaultStudyPlan(): StudyPlan {
  return { days: {}, updatedAt: 0 };
}

export function isValidPlanDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** Calendar-day arithmetic on a `YYYY-MM-DD` key (local time, DST-safe via Date). */
export function addDaysToKey(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + delta));
}

function planInt(value: unknown, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(0, Math.floor(n)));
}

export function clampPlanChapters(value: number): number {
  return planInt(value, PLAN_MAX_CHAPTERS);
}

export function clampPlanQuestions(value: number): number {
  return planInt(value, PLAN_MAX_QUESTIONS);
}

/** Validate + clamp one task. Returns null for unknown subjects or an all-zero goal. */
export function normalizePlanTask(raw: unknown): PlanTask | null {
  if (!isRecord(raw)) return null;
  const subjectId = typeof raw.subjectId === 'string' ? raw.subjectId : '';
  if (!subjectMap[subjectId]) return null;
  const chapters = clampPlanChapters(Number(raw.chapters));
  const questions = clampPlanQuestions(Number(raw.questions));
  if (chapters <= 0 && questions <= 0) return null;
  return { subjectId, chapters, questions };
}

function sortPlanTasks(tasks: PlanTask[]): PlanTask[] {
  const byId = new Map(tasks.map((t) => [t.subjectId, t]));
  return subjects.map((s) => byId.get(s.id)).filter((t): t is PlanTask => !!t);
}

/** Tolerant loader for stored/cloud plan data (drops malformed entries, dedupes subjects). */
export function normalizeStudyPlan(raw: unknown): StudyPlan {
  if (!isRecord(raw)) return defaultStudyPlan();
  const daysRaw = isRecord(raw.days) ? raw.days : {};
  const days: Record<string, PlanTask[]> = {};
  for (const key of Object.keys(daysRaw).sort()) {
    if (!isValidPlanDateKey(key) || !Array.isArray(daysRaw[key])) continue;
    const byId = new Map<string, PlanTask>();
    for (const item of daysRaw[key] as unknown[]) {
      const task = normalizePlanTask(item);
      if (task) byId.set(task.subjectId, task);
    }
    if (byId.size) days[key] = sortPlanTasks(Array.from(byId.values()));
  }
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
      ? raw.updatedAt
      : 0;
  return { days, updatedAt };
}

export function planTasksOn(plan: StudyPlan | null | undefined, dateKey: string): PlanTask[] {
  return plan?.days?.[dateKey] ?? [];
}

export function planTotals(tasks: PlanTask[]): PlanTotals {
  let chapters = 0;
  let questions = 0;
  for (const t of tasks) {
    chapters += t.chapters;
    questions += t.questions;
  }
  return { chapters, questions };
}

/** Add or replace one subject's task on a date. Invalid input leaves the state untouched. */
export function savePlanTaskIn(
  state: AppState,
  dateKey: string,
  input: PlanTaskInput,
  now: Date = new Date(),
): AppState {
  if (!isValidPlanDateKey(dateKey)) return state;
  const task = normalizePlanTask(input);
  if (!task) return state;
  const prev = state.plan ?? defaultStudyPlan();
  const list = prev.days[dateKey] ?? [];
  const nextList = sortPlanTasks([...list.filter((t) => t.subjectId !== task.subjectId), task]);
  return {
    ...state,
    plan: {
      days: { ...prev.days, [dateKey]: nextList },
      updatedAt: Math.max(now.getTime(), prev.updatedAt + 1),
    },
  };
}

/** Remove one subject's task from a date (deleting the date when it becomes empty). */
export function removePlanTaskIn(
  state: AppState,
  dateKey: string,
  subjectId: string,
  now: Date = new Date(),
): AppState {
  const prev = state.plan;
  const list = prev?.days?.[dateKey];
  if (!prev || !list || !list.some((t) => t.subjectId === subjectId)) return state;
  const remaining = list.filter((t) => t.subjectId !== subjectId);
  const days = { ...prev.days };
  if (remaining.length) days[dateKey] = remaining;
  else delete days[dateKey];
  return {
    ...state,
    plan: { days, updatedAt: Math.max(now.getTime(), prev.updatedAt + 1) },
  };
}

export function clearStudyPlanIn(state: AppState, now: Date = new Date()): AppState {
  const prev = state.plan ?? defaultStudyPlan();
  if (!Object.keys(prev.days).length) return state;
  return {
    ...state,
    plan: { days: {}, updatedAt: Math.max(now.getTime(), prev.updatedAt + 1) },
  };
}

/** Actual chapters read / questions answered on a date (0 for future dates). */
export function planProgressFor(state: AppState, dateKey: string, now: Date = new Date()): PlanProgress {
  const today = todayKey(now);
  if (dateKey === today) {
    const d = getDaily(state, now);
    return { read: d.read || 0, answered: d.answered || 0 };
  }
  if (dateKey < today) {
    const d = state.days[dateKey];
    return { read: d?.read || 0, answered: d?.answered || 0 };
  }
  return { read: 0, answered: 0 };
}

/** Completion of a day's planned units (1 chapter = 1 unit, 1 question = 1 unit). */
export function planCompletion(tasks: PlanTask[], progress: PlanProgress): PlanCompletion {
  const totals = planTotals(tasks);
  const doneUnits = Math.min(progress.read, totals.chapters) + Math.min(progress.answered, totals.questions);
  const totalUnits = totals.chapters + totals.questions;
  const pct = totalUnits ? Math.min(100, Math.round((doneUnits / totalUnits) * 100)) : 0;
  return {
    ...totals,
    read: progress.read,
    answered: progress.answered,
    pct,
    done: totalUnits > 0 && doneUnits >= totalUnits,
  };
}

/** Human-readable task goal, e.g. `讀 2 章・寫 20 題` (zero parts omitted). */
export function planTaskSummary(task: Pick<PlanTask, 'chapters' | 'questions'>): string {
  const parts: string[] = [];
  if (task.chapters > 0) parts.push(`讀 ${task.chapters} 章`);
  if (task.questions > 0) parts.push(`寫 ${task.questions} 題`);
  return parts.join('・');
}

/**
 * Snapshot consumed by the Android home-screen widget. It includes every
 * upcoming planned day so the widget can roll over at midnight without JS.
 */
export function buildStudyWidgetSnapshot(state: AppState, now: Date = new Date()): StudyWidgetSnapshot {
  const plan = state.plan ?? defaultStudyPlan();
  const today = todayKey(now);
  const days: Record<string, WidgetPlanTask[]> = {};
  for (const key of Object.keys(plan.days).sort()) {
    if (key < today) continue;
    const mapped: WidgetPlanTask[] = [];
    for (const task of plan.days[key]) {
      const subject = subjectMap[task.subjectId];
      if (!subject) continue;
      mapped.push({
        subjectId: task.subjectId,
        name: subject.name,
        shortName: SHORT_NAME[task.subjectId] || subject.name,
        color: subject.color,
        chapters: task.chapters,
        questions: task.questions,
      });
    }
    if (mapped.length) days[key] = mapped;
  }
  const d = getDaily(state, now);
  const exam = nextExamDate(now);
  return {
    v: 1,
    generatedAt: now.getTime(),
    examDate: dateKey(exam),
    examDateMs: exam.getTime(),
    days,
    progress: { date: today, read: d.read || 0, answered: d.answered || 0 },
  };
}

/* ------------------------------------------------------------------ */
/* Custom / AI-authored question bank                                 */
/* ------------------------------------------------------------------ */
function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Normalize a local/online question-bank classification name (shared by the
 * offline deck field and the shared-bank title). Empty / "未分類" means the
 * unclassified bucket; max length matches the online shared-bank title limit.
 */
export function cleanBankName(raw: unknown): string {
  const clean = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, CUSTOM_BANK_NAME_MAX);
  return clean === '未分類' ? '' : clean;
}

function cleanOptions(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const options = raw.map((o) => (typeof o === 'string' ? o.trim() : ''));
  return options.every((o) => o.length > 0) ? options : null;
}

export function normalizeCustomQuestion(raw: unknown): CustomQuestion | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id);
  const subjectId = cleanText(raw.subjectId);
  const question = cleanText(raw.question);
  const options = cleanOptions(raw.options);
  const answer = typeof raw.answer === 'number' ? raw.answer : Number(raw.answer);
  if (!id || !subjectMap[subjectId] || !question || !options) return null;
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  const createdAtRaw = Number(raw.createdAt);
  const updatedAtRaw = Number(raw.updatedAt);
  const createdAt = Number.isFinite(createdAtRaw) && createdAtRaw > 0 ? createdAtRaw : 1;
  const updatedAt =
    Number.isFinite(updatedAtRaw) && updatedAtRaw > 0 ? Math.max(createdAt, updatedAtRaw) : createdAt;
  const source: CustomQuestionSource =
    raw.source === 'ai' || raw.source === 'shared' ? raw.source : 'manual';
  const figure = normalizeQuestionFigure(raw.figure);
  return {
    id,
    subjectId,
    topic: cleanText(raw.topic),
    bank: cleanBankName(raw.bank),
    question,
    options,
    answer,
    explanation: cleanText(raw.explanation),
    ...(figure ? { figure } : {}),
    source,
    model: source === 'ai' ? cleanText(raw.model) : '',
    ...(source === 'shared' ? { sourceTitle: cleanText(raw.sourceTitle).slice(0, 60) || '共享題庫' } : {}),
    createdAt,
    updatedAt,
    ...(raw.deleted === true ? { deleted: true } : {}),
  };
}

/** Tolerant loader: drops malformed entries and dedupes by id (newest wins). */
export function normalizeCustomQuestions(raw: unknown): CustomQuestion[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, CustomQuestion>();
  for (const item of raw) {
    const q = normalizeCustomQuestion(item);
    if (!q) continue;
    const prev = byId.get(q.id);
    if (!prev || q.updatedAt >= prev.updatedAt) byId.set(q.id, q);
  }
  return Array.from(byId.values()).sort(
    (a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id),
  );
}

function newCustomQuestionId(now: Date, taken: Set<string>): string {
  for (let i = 0; i < 8; i++) {
    const id = `cq${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    if (!taken.has(id)) return id;
  }
  return `cq${now.getTime().toString(36)}${taken.size + 1}`;
}

/** Validate manual/AI input; returns the id to use or null when invalid. */
export function validateCustomQuestionInput(input: CustomQuestionInput): string | null {
  if (!input || !subjectMap[cleanText(input.subjectId)]) return '請選擇科目';
  if (!cleanText(input.question)) return '請輸入題目';
  if (!cleanOptions(input.options)) return '請完整填寫四個選項';
  if (!Number.isInteger(input.answer) || input.answer < 0 || input.answer > 3) return '請選擇正確答案';
  if (input.figure !== undefined && input.figure !== null && !normalizeQuestionFigure(input.figure)) {
    return '題目附圖格式不正確';
  }
  return null;
}

/**
 * Create or update one custom question. Passing `id` updates that question
 * (or creates one with the given id when absent); omitting it creates a new
 * question with a generated id. Invalid input returns the same state object.
 */
export function saveCustomQuestionIn(
  state: AppState,
  input: CustomQuestionInput,
  now: Date = new Date(),
): AppState {
  if (validateCustomQuestionInput(input)) return state;
  const list = state.customQuestions ?? [];
  const existing = input.id ? list.find((q) => q.id === input.id) : undefined;
  const taken = new Set(list.map((q) => q.id));
  const id = existing?.id ?? (cleanText(input.id) || newCustomQuestionId(now, taken));
  const createdAt = existing?.createdAt ?? now.getTime();
  const updatedAt = Math.max(now.getTime(), (existing?.updatedAt ?? 0) + 1);
  const source: CustomQuestionSource =
    existing?.source ?? (input.source === 'ai' || input.source === 'shared' ? input.source : 'manual');
  const sourceTitle =
    source === 'shared'
      ? (cleanText(input.sourceTitle) || existing?.sourceTitle || '共享題庫').slice(0, 60)
      : '';
  const figure = normalizeQuestionFigure(input.figure ?? existing?.figure);
  const question: CustomQuestion = {
    id,
    subjectId: cleanText(input.subjectId),
    topic: cleanText(input.topic),
    bank: cleanBankName(input.bank ?? existing?.bank ?? ''),
    question: cleanText(input.question),
    options: (cleanOptions(input.options) as string[]).slice(),
    answer: input.answer,
    explanation: cleanText(input.explanation),
    ...(figure ? { figure } : {}),
    source,
    model: source === 'ai' ? cleanText(input.model ?? existing?.model ?? '') : '',
    ...(source === 'shared' ? { sourceTitle } : {}),
    createdAt,
    updatedAt,
  };
  const next = existing
    ? list.map((q) => (q.id === id ? question : q))
    : [...list, question];
  return { ...state, customQuestions: normalizeCustomQuestions(next) };
}

/**
 * Move active custom questions into another bank/deck (used after uploading an
 * unclassified local bank under an online classification name). Soft-deleted
 * questions and invalid ids are left untouched; updatedAt bumps for sync.
 */
export function moveCustomQuestionsToBankIn(
  state: AppState,
  ids: readonly string[],
  bank: string,
  now: Date = new Date(),
): AppState {
  const wanted = new Set(ids);
  const target = cleanBankName(bank);
  if (!wanted.size) return state;
  let next = state;
  for (const q of state.customQuestions ?? []) {
    if (q.deleted || !wanted.has(q.id) || cleanBankName(q.bank) === target) continue;
    next = saveCustomQuestionIn(
      next,
      {
        id: q.id,
        subjectId: q.subjectId,
        topic: q.topic,
        bank: target,
        question: q.question,
        options: q.options,
        answer: q.answer,
        explanation: q.explanation,
        source: q.source,
        model: q.model,
        ...(q.sourceTitle ? { sourceTitle: q.sourceTitle } : {}),
      },
      now,
    );
  }
  return next;
}

/**
 * Rename every active question currently in bank `from` to bank `to`.
 * Other banks and soft-deleted questions are untouched; empty / unchanged
 * names are a no-op. Existing questions in `to` keep their bank and merge.
 */
export function renameCustomBankIn(
  state: AppState,
  from: string,
  to: string,
  now: Date = new Date(),
): AppState {
  const source = cleanBankName(from);
  const target = cleanBankName(to);
  if (!source || !target || source === target) return state;
  const ids: string[] = [];
  for (const q of state.customQuestions ?? []) {
    if (!q.deleted && cleanBankName(q.bank) === source) ids.push(q.id);
  }
  if (!ids.length) return state;
  return moveCustomQuestionsToBankIn(state, ids, target, now);
}

/**
 * Remove a local bank while keeping its questions: every active question in
 * the bank is moved to the unclassified bucket (`bank: ''`).
 */
export function deleteCustomBankIn(state: AppState, name: string, now: Date = new Date()): AppState {
  const source = cleanBankName(name);
  if (!source) return state;
  const ids: string[] = [];
  for (const q of state.customQuestions ?? []) {
    if (!q.deleted && cleanBankName(q.bank) === source) ids.push(q.id);
  }
  if (!ids.length) return state;
  return moveCustomQuestionsToBankIn(state, ids, '', now);
}

/** Add a batch (e.g. AI-generated questions) with generated ids. */
export function addCustomQuestionsIn(
  state: AppState,
  inputs: CustomQuestionInput[],
  now: Date = new Date(),
): AppState {
  let next = state;
  for (const input of inputs) {
    if (validateCustomQuestionInput(input)) continue;
    const taken = new Set((next.customQuestions ?? []).map((q) => q.id));
    const id = cleanText(input.id) && !taken.has(cleanText(input.id)) ? cleanText(input.id) : newCustomQuestionId(now, taken);
    next = saveCustomQuestionIn(next, { ...input, id }, now);
  }
  return next;
}

/** Soft-delete one custom question (kept for cross-device sync convergence). */
export function deleteCustomQuestionIn(
  state: AppState,
  id: string,
  now: Date = new Date(),
): AppState {
  const list = state.customQuestions ?? [];
  const existing = list.find((q) => q.id === id);
  if (!existing || existing.deleted) return state;
  const updated: CustomQuestion = {
    ...existing,
    deleted: true,
    updatedAt: Math.max(now.getTime(), existing.updatedAt + 1),
  };
  return {
    ...state,
    customQuestions: normalizeCustomQuestions(list.map((q) => (q.id === id ? updated : q))),
  };
}

/** Active (non-deleted) custom questions, newest first. */
export function activeCustomQuestions(list: CustomQuestion[] | undefined | null): CustomQuestion[] {
  return (list ?? []).filter((q) => !q.deleted);
}

/* ------------------------------------------------------------------ */
/* User-created subjects & chapters                                   */
/* ------------------------------------------------------------------ */

export const CUSTOM_SUBJECT_NAME_MAX = 20;
export const CUSTOM_SUBJECT_TAGLINE_MAX = 50;
export const CUSTOM_SUBJECT_DESCRIPTION_MAX = 200;
export const CUSTOM_CHAPTER_TITLE_MAX = 40;
export const CUSTOM_CHAPTER_SUBTITLE_MAX = 60;
export const CUSTOM_CHAPTER_CONTENT_MAX = 5000;

export const CUSTOM_SUBJECT_PALETTE: { color: string; tint: string }[] = [
  { color: '#2C6F9B', tint: '#E4F0F8' },
  { color: '#2E7D6E', tint: '#E1F1EC' },
  { color: '#A4582E', tint: '#F8EADF' },
  { color: '#7A5AA6', tint: '#EEE7F7' },
  { color: '#3B7A45', tint: '#E3F1E5' },
  { color: '#A34D63', tint: '#F8E5EB' },
];

export function isCustomSubjectId(id: string): boolean {
  return typeof id === 'string' && id.startsWith('custom-subj-');
}

export function isCustomChapterId(id: string): boolean {
  return typeof id === 'string' && id.startsWith('custom-ch-');
}

function cleanMultiline(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

function paletteFor(rawColor: unknown, seed: string): { color: string; tint: string } {
  const wanted = cleanText(rawColor).toLowerCase();
  const match = CUSTOM_SUBJECT_PALETTE.find((p) => p.color.toLowerCase() === wanted);
  if (match) return match;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return CUSTOM_SUBJECT_PALETTE[hash % CUSTOM_SUBJECT_PALETTE.length];
}

export function activeCustomSubjects(list: CustomSubject[] | undefined | null): CustomSubject[] {
  return (list ?? []).filter((s) => !s.deleted);
}

export function activeCustomChapters(list: CustomChapter[] | undefined | null): CustomChapter[] {
  return (list ?? []).filter((c) => !c.deleted);
}

export function normalizeCustomSubject(raw: unknown): CustomSubject | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id);
  if (!isCustomSubjectId(id)) return null;
  const name = cleanText(raw.name).slice(0, CUSTOM_SUBJECT_NAME_MAX);
  if (!name) return null;
  const createdAtRaw = Number(raw.createdAt);
  const updatedAtRaw = Number(raw.updatedAt);
  const createdAt = Number.isFinite(createdAtRaw) && createdAtRaw > 0 ? createdAtRaw : 1;
  const updatedAt =
    Number.isFinite(updatedAtRaw) && updatedAtRaw > 0 ? Math.max(createdAt, updatedAtRaw) : createdAt;
  const theme = paletteFor(raw.color, id);
  const iconRaw = cleanText(raw.icon);
  const icon = Array.from(iconRaw)[0] || Array.from(name)[0] || '自';
  return {
    id,
    name,
    tagline: cleanText(raw.tagline).slice(0, CUSTOM_SUBJECT_TAGLINE_MAX),
    description: cleanMultiline(raw.description, CUSTOM_SUBJECT_DESCRIPTION_MAX),
    icon,
    color: theme.color,
    tint: theme.tint,
    createdAt,
    updatedAt,
    ...(raw.deleted === true ? { deleted: true } : {}),
  };
}

export function normalizeCustomSubjects(raw: unknown): CustomSubject[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, CustomSubject>();
  for (const item of raw) {
    const s = normalizeCustomSubject(item);
    if (!s) continue;
    const prev = byId.get(s.id);
    if (!prev || s.updatedAt >= prev.updatedAt) byId.set(s.id, s);
  }
  return Array.from(byId.values()).sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
}

export function normalizeCustomChapter(raw: unknown): CustomChapter | null {
  if (!isRecord(raw)) return null;
  const id = cleanText(raw.id);
  if (!isCustomChapterId(id)) return null;
  const subjectId = cleanText(raw.subjectId);
  if (!subjectId) return null;
  const volRaw = cleanText(raw.vol);
  if (volRaw && !VOL_KEYS.includes(volRaw as VolKey)) return null;
  const vol = volRaw ? (volRaw as VolKey) : undefined;
  const title = cleanText(raw.title).slice(0, CUSTOM_CHAPTER_TITLE_MAX);
  if (!title) return null;
  const createdAtRaw = Number(raw.createdAt);
  const updatedAtRaw = Number(raw.updatedAt);
  const createdAt = Number.isFinite(createdAtRaw) && createdAtRaw > 0 ? createdAtRaw : 1;
  const updatedAt =
    Number.isFinite(updatedAtRaw) && updatedAtRaw > 0 ? Math.max(createdAt, updatedAtRaw) : createdAt;
  return {
    id,
    subjectId,
    ...(vol ? { vol } : {}),
    title,
    subtitle: cleanText(raw.subtitle).slice(0, CUSTOM_CHAPTER_SUBTITLE_MAX),
    content: cleanMultiline(raw.content, CUSTOM_CHAPTER_CONTENT_MAX),
    createdAt,
    updatedAt,
    ...(raw.deleted === true ? { deleted: true } : {}),
  };
}

export function normalizeCustomChapters(raw: unknown): CustomChapter[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, CustomChapter>();
  for (const item of raw) {
    const c = normalizeCustomChapter(item);
    if (!c) continue;
    const prev = byId.get(c.id);
    if (!prev || c.updatedAt >= prev.updatedAt) byId.set(c.id, c);
  }
  return Array.from(byId.values()).sort(
    (a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
}

export function validateCustomSubjectInput(input: CustomSubjectInput): string | null {
  if (!input || typeof input !== 'object') return '科目資料格式不正確';
  const name = cleanText((input as CustomSubjectInput).name);
  if (!name) return '請輸入科目名稱';
  if (Array.from(name).length > CUSTOM_SUBJECT_NAME_MAX) return `科目名稱最多 ${CUSTOM_SUBJECT_NAME_MAX} 字`;
  if (cleanText(input.tagline).length > CUSTOM_SUBJECT_TAGLINE_MAX) {
    return `科目標語最多 ${CUSTOM_SUBJECT_TAGLINE_MAX} 字`;
  }
  if (cleanMultiline(input.description, CUSTOM_SUBJECT_DESCRIPTION_MAX + 1).length > CUSTOM_SUBJECT_DESCRIPTION_MAX) {
    return `科目說明最多 ${CUSTOM_SUBJECT_DESCRIPTION_MAX} 字`;
  }
  return null;
}

function newCustomEntityId(prefix: string, now: Date, taken: Set<string>): string {
  for (let i = 0; i < 8; i += 1) {
    const id = `${prefix}${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    if (!taken.has(id)) return id;
  }
  return `${prefix}${now.getTime().toString(36)}${taken.size + 1}`;
}

export function saveCustomSubjectIn(
  state: AppState,
  input: CustomSubjectInput,
  now: Date = new Date(),
): AppState {
  if (validateCustomSubjectInput(input)) return state;
  const list = state.customSubjects ?? [];
  const existing = input.id ? list.find((s) => s.id === input.id) : undefined;
  const taken = new Set(list.map((s) => s.id));
  const inputId = cleanText(input.id);
  const id =
    existing?.id ??
    (isCustomSubjectId(inputId) && !taken.has(inputId)
      ? inputId
      : newCustomEntityId('custom-subj-', now, taken));
  const createdAt = existing?.createdAt ?? now.getTime();
  const updatedAt = Math.max(now.getTime(), (existing?.updatedAt ?? 0) + 1);
  const saved = normalizeCustomSubject({
    id,
    name: cleanText(input.name),
    tagline: cleanText(input.tagline),
    description: cleanMultiline(input.description, CUSTOM_SUBJECT_DESCRIPTION_MAX),
    icon: input.icon ?? existing?.icon,
    color: input.color ?? existing?.color,
    createdAt,
    updatedAt,
  });
  if (!saved) return state;
  const next = existing ? list.map((s) => (s.id === id ? saved : s)) : [...list, saved];
  return { ...state, customSubjects: normalizeCustomSubjects(next) };
}

export function deleteCustomSubjectIn(
  state: AppState,
  id: string,
  now: Date = new Date(),
): AppState {
  if (!isCustomSubjectId(id)) return state;
  const list = state.customSubjects ?? [];
  const existing = list.find((s) => s.id === id);
  if (!existing || existing.deleted) return state;
  const stamp = Math.max(now.getTime(), existing.updatedAt + 1);
  const customSubjects = normalizeCustomSubjects(
    list.map((s) => (s.id === id ? { ...s, deleted: true, updatedAt: stamp } : s)),
  );
  const removedChapterIds = new Set(
    (state.customChapters ?? [])
      .filter((c) => c.subjectId === id && !c.deleted)
      .map((c) => c.id),
  );
  const customChapters = normalizeCustomChapters(
    (state.customChapters ?? []).map((c) =>
      c.subjectId === id && !c.deleted
        ? { ...c, deleted: true, updatedAt: Math.max(stamp, c.updatedAt + 1) }
        : c,
    ),
  );
  const studied = { ...state.studied };
  const bookmarks = { ...state.bookmarks };
  for (const cid of removedChapterIds) {
    delete studied[cid];
    delete bookmarks[cid];
  }
  return {
    ...state,
    customSubjects,
    customChapters,
    studied,
    bookmarks,
    lastChapter: state.lastChapter && removedChapterIds.has(state.lastChapter) ? null : state.lastChapter,
  };
}

function subjectExistsForCustomChapter(state: AppState, subjectId: string): boolean {
  if (isCustomSubjectId(subjectId)) {
    return activeCustomSubjects(state.customSubjects).some((s) => s.id === subjectId);
  }
  const baseSubject = subjectMap[subjectId];
  return !!baseSubject && !baseSubject.custom;
}

export function validateCustomChapterInput(input: CustomChapterInput, state?: AppState): string | null {
  if (!input || typeof input !== 'object') return '章節資料格式不正確';
  const subjectId = cleanText((input as CustomChapterInput).subjectId);
  if (!subjectId) return '請選擇科目';
  if (state && !subjectExistsForCustomChapter(state, subjectId)) return '找不到這個科目';
  if (!state && !subjectMap[subjectId]) return '找不到這個科目';
  const vol = cleanText(input.vol);
  if (vol && !VOL_KEYS.includes(vol as VolKey)) return '請選擇冊別';
  const title = cleanText(input.title);
  if (!title) return '請輸入章節名稱';
  if (Array.from(title).length > CUSTOM_CHAPTER_TITLE_MAX) return `章節名稱最多 ${CUSTOM_CHAPTER_TITLE_MAX} 字`;
  if (cleanText(input.subtitle).length > CUSTOM_CHAPTER_SUBTITLE_MAX) {
    return `章節副標最多 ${CUSTOM_CHAPTER_SUBTITLE_MAX} 字`;
  }
  const content = cleanMultiline(input.content, CUSTOM_CHAPTER_CONTENT_MAX + 1);
  if (content.length > CUSTOM_CHAPTER_CONTENT_MAX) return `章節內容最多 ${CUSTOM_CHAPTER_CONTENT_MAX} 字`;
  return null;
}

export function saveCustomChapterIn(
  state: AppState,
  input: CustomChapterInput,
  now: Date = new Date(),
): AppState {
  if (validateCustomChapterInput(input, state)) return state;
  const list = state.customChapters ?? [];
  const existing = input.id ? list.find((c) => c.id === input.id) : undefined;
  const taken = new Set(list.map((c) => c.id));
  const inputId = cleanText(input.id);
  const id =
    existing?.id ??
    (isCustomChapterId(inputId) && !taken.has(inputId)
      ? inputId
      : newCustomEntityId('custom-ch-', now, taken));
  const createdAt = existing?.createdAt ?? now.getTime();
  const updatedAt = Math.max(now.getTime(), (existing?.updatedAt ?? 0) + 1);
  const saved = normalizeCustomChapter({
    id,
    subjectId: cleanText(input.subjectId),
    ...(cleanText(input.vol) ? { vol: cleanText(input.vol) } : {}),
    title: cleanText(input.title),
    subtitle: cleanText(input.subtitle),
    content: cleanMultiline(input.content, CUSTOM_CHAPTER_CONTENT_MAX),
    createdAt,
    updatedAt,
  });
  if (!saved) return state;
  const next = existing ? list.map((c) => (c.id === id ? saved : c)) : [...list, saved];
  return { ...state, customChapters: normalizeCustomChapters(next) };
}

export function deleteCustomChapterIn(
  state: AppState,
  id: string,
  now: Date = new Date(),
): AppState {
  if (!isCustomChapterId(id)) return state;
  const list = state.customChapters ?? [];
  const existing = list.find((c) => c.id === id);
  if (!existing || existing.deleted) return state;
  const updatedAt = Math.max(now.getTime(), existing.updatedAt + 1);
  const next = list.map((c) => (c.id === id ? { ...c, deleted: true, updatedAt } : c));
  const studied = { ...state.studied };
  const bookmarks = { ...state.bookmarks };
  delete studied[id];
  delete bookmarks[id];
  return {
    ...state,
    customChapters: normalizeCustomChapters(next),
    studied,
    bookmarks,
    lastChapter: state.lastChapter === id ? null : state.lastChapter,
  };
}

function synthesizeCustomChapter(c: CustomChapter, volIdx: number, subjNum: number): Chapter {
  return {
    id: c.id,
    subjectId: c.subjectId,
    ...(c.vol ? { vol: c.vol } : {}),
    volIdx,
    subjNum,
    title: c.title,
    subtitle: c.subtitle || '自訂章節筆記',
    summary: c.content || c.subtitle || '自訂章節',
    points: [],
    details: [],
    tables: [],
    figures: [],
    tip: '',
    pitfall: '',
    keywords: [],
    quiz: [],
    custom: true,
  };
}

function buildMergedCustomIndex(
  base: CurriculumIndex,
  customSubjects: CustomSubject[] | undefined,
  customChapters: CustomChapter[] | undefined,
): CurriculumIndex {
  const activeSubjects = activeCustomSubjects(customSubjects);
  const customSubjectIds = new Set(activeSubjects.map((s) => s.id));
  const activeChapters = activeCustomChapters(customChapters).filter(
    (c) => !!base.subjectMap[c.subjectId] || customSubjectIds.has(c.subjectId),
  );
  if (!activeSubjects.length && !activeChapters.length) return base;

  const customBySubject = new Map<string, CustomChapter[]>();
  for (const c of activeChapters) {
    const list = customBySubject.get(c.subjectId);
    if (list) list.push(c);
    else customBySubject.set(c.subjectId, [c]);
  }

  const mergedSubjects: Subject[] = [];
  const extraChapters: Chapter[] = [];
  for (const baseSubject of base.subjects) {
    const extras = customBySubject.get(baseSubject.id);
    if (!extras || !extras.length) {
      mergedSubjects.push(baseSubject);
      continue;
    }
    const vols = Object.fromEntries(
      VOL_KEYS.map((k) => [k, (baseSubject.vols[k] ?? []).slice()]),
    ) as Record<VolKey, Chapter[]>;
    const chapters = baseSubject.chapters.slice();
    extras.forEach((c, i) => {
      const volIdx = c.vol ? vols[c.vol].length + 1 : chapters.length + 1;
      const synthetic = synthesizeCustomChapter(c, volIdx, baseSubject.chapters.length + i + 1);
      if (c.vol) vols[c.vol].push(synthetic);
      chapters.push(synthetic);
      extraChapters.push(synthetic);
    });
    mergedSubjects.push({ ...baseSubject, chapters, vols, count: chapters.length });
  }

  for (const cs of activeSubjects) {
    const extras = customBySubject.get(cs.id) ?? [];
    const vols = Object.fromEntries(VOL_KEYS.map((k) => [k, [] as Chapter[]])) as Record<VolKey, Chapter[]>;
    const chapters: Chapter[] = [];
    extras.forEach((c, i) => {
      const volIdx = c.vol ? vols[c.vol].length + 1 : chapters.length + 1;
      const synthetic = synthesizeCustomChapter(c, volIdx, i + 1);
      if (c.vol) vols[c.vol].push(synthetic);
      chapters.push(synthetic);
      extraChapters.push(synthetic);
    });
    mergedSubjects.push({
      id: cs.id,
      name: cs.name,
      domain: 'custom',
      domainLabel: '自訂',
      icon: cs.icon,
      color: cs.color,
      tint: cs.tint,
      tagline: cs.tagline || '自訂科目',
      description: cs.description || cs.tagline || '使用者自訂的科目與章節。',
      chapters,
      vols,
      count: chapters.length,
      custom: true,
    });
  }

  const mergedChapters = [...base.chapters, ...extraChapters];
  const mergedSubjectMap: Record<string, Subject> = {};
  for (const s of mergedSubjects) mergedSubjectMap[s.id] = s;
  const mergedChapterMap: Record<string, Chapter> = { ...base.chapterMap };
  for (const ch of extraChapters) mergedChapterMap[ch.id] = ch;
  const mergedVolChapters = Object.fromEntries(
    VOL_KEYS.map((k) => [k, (base.volChapters[k] ?? []).slice()]),
  ) as Record<VolKey, Chapter[]>;
  for (const ch of extraChapters) {
    if (ch.vol) mergedVolChapters[ch.vol].push(ch);
  }
  return {
    subjects: mergedSubjects,
    subjectMap: mergedSubjectMap,
    chapters: mergedChapters,
    chapterMap: mergedChapterMap,
    quizMap: base.quizMap,
    volChapters: mergedVolChapters,
    totalChapters: mergedChapters.length,
    totalQuizzes: base.totalQuizzes,
  };
}

/** Mark a chapter as studied/read (first visit today counts toward 每日任務). */
export function visitChapterIn(state: AppState, chapterId: string, now: Date = new Date()): AppState {
  const isCustom = activeCustomChapters(state.customChapters).some((c) => c.id === chapterId);
  if (!chapterMap[chapterId] && !isCustom) return state;
  const base = withDaily(state, now);
  const today = todayKey(now);
  const d = base.daily;
  const firstReadToday = !d.chapters[chapterId];
  const daily: Daily = firstReadToday
    ? { ...d, chapters: { ...d.chapters, [chapterId]: 1 }, read: d.read + 1 }
    : d;
  const day: DayStat = base.days[today] ?? { read: 0, answered: 0 };
  let next: AppState = {
    ...base,
    studied: base.studied[chapterId] ? base.studied : { ...base.studied, [chapterId]: now.getTime() },
    lastChapter: chapterId,
    daily,
    days: { ...base.days, [today]: { ...day, read: day.read + 1 } },
  };
  next = touchStreakState(next, now);
  return next;
}

/**
 * Record one answer. In both modes the last answer for a question decides
 * whether it is in the wrongbook: a correct answer removes it (and bumps
 * daily.fixed), a wrong answer (re)adds it.
 */
export function recordAnswerIn(
  state: AppState,
  quizId: string,
  chosen: number | null,
  correct: boolean,
  now: Date = new Date(),
): AppState {
  const q = bankQuestion(quizId, state);
  if (!q) return state;
  const base = withDaily(state, now);
  const today = todayKey(now);
  const prev = base.qstats[quizId] ?? { ok: false, right: 0, wrong: 0 };
  const stat: QStat = { ...prev, ok: !!correct };
  const wrong: Record<string, WrongEntry> = { ...base.wrong };
  let fixedInc = 0;
  if (correct) {
    stat.right += 1;
    if (wrong[quizId]) {
      delete wrong[quizId];
      fixedInc = 1;
    }
  } else {
    stat.wrong += 1;
    wrong[quizId] = {
      wrongCount: (wrong[quizId]?.wrongCount ?? 0) + 1,
      lastWrongAt: now.getTime(),
      chosen,
    };
  }
  const daily: Daily = { ...base.daily, answered: base.daily.answered + 1, fixed: base.daily.fixed + fixedInc };
  const day: DayStat = base.days[today] ?? { read: 0, answered: 0 };
  let next: AppState = {
    ...base,
    qstats: { ...base.qstats, [quizId]: stat },
    wrong,
    daily,
    days: { ...base.days, [today]: { ...day, answered: day.answered + 1 } },
  };
  next = touchStreakState(next, now);
  return next;
}

export function chapterMastery(state: AppState, ch: Chapter): number | null {
  let ok = 0;
  let seen = 0;
  for (const q of ch.quiz) {
    const st = state.qstats[q.id];
    if (st) {
      seen += 1;
      if (st.ok) ok += 1;
    }
  }
  if (!seen) return null;
  return Math.round((ok / ch.quiz.length) * 100);
}

export function courseMastery(state: AppState, subject: Subject): number {
  if (!subject.chapters.length) return 0;
  let sum = 0;
  for (const ch of subject.chapters) sum += chapterMastery(state, ch) ?? 0;
  return Math.round(sum / subject.chapters.length);
}

export function studiedCount(state: AppState, list: Chapter[]): number {
  let n = 0;
  for (const ch of list) if (state.studied[ch.id]) n += 1;
  return n;
}

export function masteredCount(state: AppState, list: Chapter[]): number {
  let n = 0;
  for (const ch of list) if (chapterMastery(state, ch) === 100) n += 1;
  return n;
}

export function overallAnswered(state: AppState): { right: number; total: number } {
  let right = 0;
  let total = 0;
  for (const st of Object.values(state.qstats)) {
    right += st.right || 0;
    total += (st.right || 0) + (st.wrong || 0);
  }
  return { right, total };
}

export function findRecord(state: AppState, id: string | undefined): HistoryRecord | null {
  if (!id) return null;
  return state.history.find((r) => r.id === id) ?? null;
}

export function sortedWrongIds(state: AppState): string[] {
  return Object.keys(state.wrong)
    .filter((id) => !!bankQuestion(id, state))
    .sort((a, b) => (state.wrong[b].lastWrongAt || 0) - (state.wrong[a].lastWrongAt || 0));
}

export function sortedBookmarkIds(state: AppState): string[] {
  return Object.keys(state.bookmarks)
    .filter((id) => !!chapterMap[id])
    .sort((a, b) => (state.bookmarks[b] || 0) - (state.bookmarks[a] || 0));
}

/* ------------------------------------------------------------------ */
/* Quiz selection, session creation & finishing                       */
/* ------------------------------------------------------------------ */
export function shuffle<T>(input: T[], rng: () => number = Math.random): T[] {
  const arr = input.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Quiz ids in chapter order for the given volumes / subjects. Empty list = no filter. */
export function quizzesIn(vols: string[] | null | undefined, subjectIds: string[] | null | undefined): string[] {
  const vs = new Set(vols || []);
  const ss = new Set(subjectIds || []);
  const out: string[] = [];
  for (const ch of chapters) {
    if (vols && vols.length && (!ch.vol || !vs.has(ch.vol))) continue;
    if (subjectIds && subjectIds.length && !ss.has(ch.subjectId)) continue;
    for (const q of ch.quiz) out.push(q.id);
  }
  return out;
}

export function scopeLabelOf(vols: string[] | null | undefined, subjectIds: string[] | null | undefined): string {
  const v = vols || [];
  const s = subjectIds || [];
  const allVols = v.length === 0 || v.length === VOL_KEYS.length;
  const allSubs = s.length === 0 || s.length === subjects.length;
  let volPart: string;
  let subjPart: string;
  if (allVols) volPart = '全冊別';
  else if (v.length === 1) volPart = VOL_LABEL[v[0]] || v[0];
  else volPart = `${v.length} 個冊別`;
  if (allSubs) subjPart = '全科目';
  else if (s.length === 1) subjPart = subjectMap[s[0]]?.name || s[0];
  else subjPart = `${s.length} 科`;
  return `${volPart}・${subjPart}`;
}

export type LaunchParams = {
  mode: Mode;
  vols?: string[];
  subjectIds?: string[];
  count?: number;
  explicitIds?: string[] | null;
  /** Keep explicitIds in the given order instead of shuffling (full past-exam papers use original order). */
  preserveOrder?: boolean;
  label?: string | null;
  retrySpec?: RetrySpec | null;
  now?: Date;
  rng?: () => number;
};

/** Create a session (does not mutate state). Returns null when the pool is empty. */
export function createSession(state: AppState, params: LaunchParams): Session | null {
  const now = params.now ?? new Date();
  const rng = params.rng ?? Math.random;
  const vols = params.vols ?? [];
  const subjectIds = params.subjectIds ?? [];
  const pool = params.explicitIds ? params.explicitIds.slice() : quizzesIn(vols, subjectIds);
  if (!pool.length) return null;
  const mixed = params.preserveOrder ? pool : shuffle(pool, rng);
  const wanted = params.count || mixed.length;
  const n = Math.min(Math.max(1, wanted), mixed.length);
  const ids = mixed.slice(0, n);
  return {
    id: `q${now.getTime()}`,
    mode: params.mode,
    scopeLabel: params.label || scopeLabelOf(vols, subjectIds),
    vols: vols.slice(),
    subjectIds: subjectIds.slice(),
    count: n,
    startedAt: now.getTime(),
    finished: false,
    recordId: null,
    index: 0,
    ...(params.retrySpec ? { retrySpec: params.retrySpec } : {}),
    items: ids.map((quizId) => ({
      quizId,
      chosen: null,
      correct: null,
      recorded: false,
      // Past-exam questions keep the original A–D order (picture options in the
      // original-paper crop are labelled A–D); chapter quizzes shuffle options.
      order: isExamQuestionId(quizId) ? [0, 1, 2, 3] : shuffle([0, 1, 2, 3], rng),
    })),
  };
}

export function effectiveCount(sel: QuizSelection): { avail: number; effective: number } {
  const avail = quizzesIn(sel.vols, sel.subjects).length;
  return { avail, effective: avail ? Math.min(sel.count, avail) : 0 };
}

/** Toggle helpers implement the "全部 → 單選 → 多選 → 全部" chip behaviour. */
export function toggleVolume(sel: QuizSelection, vol: VolKey): QuizSelection {
  let vols: VolKey[];
  if (sel.vols.length === VOL_KEYS.length) {
    vols = [vol];
  } else {
    vols = sel.vols.includes(vol) ? sel.vols.filter((v) => v !== vol) : [...sel.vols, vol];
    if (!vols.length) vols = VOL_KEYS.slice();
  }
  return { ...sel, vols };
}

export function toggleSubject(sel: QuizSelection, subjectId: string): QuizSelection {
  const all = subjects.map((s) => s.id);
  let list: string[];
  if (sel.subjects.length === all.length) {
    list = [subjectId];
  } else {
    list = sel.subjects.includes(subjectId)
      ? sel.subjects.filter((x) => x !== subjectId)
      : [...sel.subjects, subjectId];
    if (!list.length) list = all;
  }
  return { ...sel, subjects: list };
}

/** Pick an option in the current question (displayIndex refers to the shuffled order). */
export function applyPick(state: AppState, displayIndex: number, now: Date = new Date()): AppState {
  const s = state.session;
  if (!s || s.finished) return state;
  const item = s.items[s.index];
  if (!item) return state;
  const q = bankQuestion(item.quizId, state);
  if (!q) return state;
  const order = item.order && item.order.length === 4 ? item.order : [0, 1, 2, 3];
  if (!Number.isInteger(displayIndex) || displayIndex < 0 || displayIndex >= order.length) return state;
  const pick = order[displayIndex];
  if (typeof pick !== 'number' || pick < 0 || pick >= q.options.length) return state;

  if (s.mode === 'practice') {
    if (item.recorded) return state;
    const correct = pick === q.answer;
    const items = s.items.map((it, i) => (i === s.index ? { ...it, chosen: pick, correct, recorded: true } : it));
    return recordAnswerIn({ ...state, session: { ...s, items } }, item.quizId, pick, correct, now);
  }

  const items = s.items.map((it, i) => (i === s.index ? { ...it, chosen: pick } : it));
  return { ...state, session: { ...s, items } };
}

/**
 * Move to the next question, or finish the quiz on the last one.
 * Returns `{ state, recordId }`; recordId is non-null only when the quiz was submitted.
 */
export function advanceSession(
  state: AppState,
  now: Date = new Date(),
): { state: AppState; recordId: string | null } {
  const s = state.session;
  if (!s || s.finished) return { state, recordId: null };
  const cur = s.items[s.index];
  if (!cur) return { state, recordId: null };
  if (s.mode === 'mock' && cur.chosen == null) return { state, recordId: null };
  if (s.mode === 'practice' && !cur.recorded) return { state, recordId: null };

  if (s.index < s.items.length - 1) {
    return { state: { ...state, session: { ...s, index: s.index + 1 } }, recordId: null };
  }

  // Submit: record every item that was not recorded yet (mock mode records here).
  let next = withDaily(state, now);
  const finalItems: SessionItem[] = [];
  for (const it of s.items) {
    if (it.recorded) {
      finalItems.push(it);
      continue;
    }
    const q = bankQuestion(it.quizId, next);
    if (it.chosen != null && q) {
      const correct = it.chosen === q.answer;
      next = recordAnswerIn(next, it.quizId, it.chosen, correct, now);
      finalItems.push({ ...it, correct, recorded: true });
    } else {
      finalItems.push({ ...it, chosen: null, correct: null, recorded: true });
    }
  }

  const correct = finalItems.filter((it) => it.correct === true).length;
  const total = finalItems.length;
  const d = withDaily(next, now);
  next = { ...next, daily: { ...d.daily, quizzes: d.daily.quizzes + 1 } };
  next = touchStreakState(next, now);

  const rec: HistoryRecord = {
    id: `r${now.getTime()}`,
    ts: now.getTime(),
    mode: s.mode,
    scopeLabel: s.scopeLabel,
    total,
    correct,
    durationSec: Math.max(1, Math.round((now.getTime() - s.startedAt) / 1000)),
    vols: s.vols || [],
    subjectIds: s.subjectIds || [],
    count: s.count || total,
    wrong: finalItems.filter((it) => it.correct !== true).map((it) => ({ q: it.quizId, chosen: it.chosen })),
    ...(s.retrySpec ? { retrySpec: s.retrySpec } : {}),
  };
  next = {
    ...next,
    history: [rec, ...next.history].slice(0, 60),
    session: { ...s, items: finalItems, finished: true, recordId: rec.id },
  };
  return { state: next, recordId: rec.id };
}

/* ------------------------------------------------------------------ */
/* Search                                                             */
/* ------------------------------------------------------------------ */
export function tokenizeQuery(query: string): string[] {
  return String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function searchSnippet(ch: Chapter, tokens: string[]): string {
  const candidates = [
    ch.summary,
    ...ch.points.map((p) => p.t),
    ...ch.details.map((d) => d.t),
    ...ch.tables.map((tb) => `${tb.title}：${tb.rows.map((r) => r.join('、')).join('；')}`),
    ...ch.figures.map((fig) => geoFigureSearchText(fig)),
    ch.tip,
    ch.pitfall,
  ];
  for (const cand of candidates) {
    const raw = String(cand);
    const low = raw.toLowerCase();
    for (const token of tokens) {
      const pos = low.indexOf(token);
      if (pos >= 0) {
        const start = Math.max(0, pos - 28);
        const end = Math.min(raw.length, pos + 62);
        return (start > 0 ? '…' : '') + raw.slice(start, end) + (end < raw.length ? '…' : '');
      }
    }
  }
  return ch.summary;
}

export function doSearch(query: string): { ch: Chapter; score: number }[] {
  const tokens = tokenizeQuery(query);
  if (!tokens.length) return [];
  const results: { ch: Chapter; score: number }[] = [];
  for (const ch of chapters) {
    const hay = (
      ch.title +
      ' ' +
      ch.subtitle +
      ' ' +
      ch.summary +
      ' ' +
      ch.points.map((p) => `${p.h} ${p.t}`).join(' ') +
      ' ' +
      ch.details.map((d) => `${d.h} ${d.t}`).join(' ') +
      ' ' +
      ch.tables
        .map((tb) => `${tb.title} ${tb.headers.join(' ')} ${tb.rows.map((r) => r.join(' ')).join(' ')}`)
        .join(' ') +
      ' ' +
      ch.figures.map((fig) => geoFigureSearchText(fig)).join(' ') +
      ' ' +
      ch.keywords.join(' ') +
      ' ' +
      ch.tip +
      ' ' +
      ch.pitfall +
      ' ' +
      ch.quiz.map((q) => `${q.q} ${q.options.join(' ')}`).join(' ')
    ).toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;
    const head = `${ch.title} ${ch.subtitle} ${ch.keywords.join(' ')}`.toLowerCase();
    let score = 0;
    for (const t of tokens) if (head.includes(t)) score += 3;
    results.push({ ch, score });
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, 40);
}

export type HighlightSegment = { text: string; hit: boolean };

/** Split text into plain / highlighted segments for every keyword occurrence. */
export function highlightSegments(text: string, tokens: string[]): HighlightSegment[] {
  const raw = String(text ?? '');
  const lower = raw.toLowerCase();
  const ranges: [number, number][] = [];
  for (const token of tokens) {
    const t = token.toLowerCase();
    if (!t) continue;
    let from = 0;
    while (from <= lower.length - t.length) {
      const idx = lower.indexOf(t, from);
      if (idx < 0) break;
      ranges.push([idx, idx + t.length]);
      from = idx + t.length;
    }
  }
  if (!ranges.length) return raw ? [{ text: raw, hit: false }] : [];
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  const out: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) out.push({ text: raw.slice(cursor, start), hit: false });
    out.push({ text: raw.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < raw.length) out.push({ text: raw.slice(cursor), hit: false });
  return out;
}
