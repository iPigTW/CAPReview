/**
 * Pure helpers for AI question generation: provider presets, prompt builder,
 * OpenAI-compatible response parsing and validation into CustomQuestionInput.
 * Kept free of React Native / network imports so `bun test` can cover it.
 */
import {
  subjectMap,
  type CustomQuestionInput,
} from './core';
import { AI_PLAIN_TEXT_INSTRUCTION, toPlainAIText } from './aiText';
import { normalizeQuestionFigure } from './questionFigure';

export type AIProviderId = 'openai' | 'deepseek' | 'gemini' | 'openrouter' | 'groq' | 'custom';
export type AIDifficulty = 'basic' | 'medium' | 'advanced';

export type AIConfig = {
  provider: AIProviderId;
  baseUrl: string;
  model: string;
  apiKey: string;
  timeoutSec: number;
};

export type AIProviderPreset = {
  id: AIProviderId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  hint: string;
};

export const AI_PROVIDERS: AIProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    hint: 'OpenAI 官方 Chat Completions API',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    defaultModel: 'deepseek-chat',
    hint: 'DeepSeek 官方 API（OpenAI 相容）',
  },
  {
    id: 'gemini',
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash',
    hint: 'Google Gemini 的 OpenAI 相容端點',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'openai/gpt-4o-mini',
    hint: '同一個金鑰可選多家模型（需填完整模型代號）',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    hint: 'Groq 高速推論 API（OpenAI 相容）',
  },
  {
    id: 'custom',
    label: '自訂端點',
    baseUrl: '',
    defaultModel: '',
    hint: '任何 OpenAI 相容的 /chat/completions 端點（含本機模型）',
  },
];

export const AI_TIMEOUT_MIN = 10;
export const AI_TIMEOUT_MAX = 600;
export const DEFAULT_AI_TIMEOUT_SEC = 90;

export const DEFAULT_AI_CONFIG: AIConfig = {
  provider: 'openai',
  baseUrl: AI_PROVIDERS[0].baseUrl,
  model: AI_PROVIDERS[0].defaultModel,
  apiKey: '',
  timeoutSec: DEFAULT_AI_TIMEOUT_SEC,
};

export const AI_COUNT_MIN = 1;
export const AI_COUNT_MAX = 20;
export const AI_TOPIC_MAX = 120;
export const AI_EXTRA_PROMPT_MAX = 300;
export const AI_ERROR_DETAIL_MAX = 2000;
export const AI_ERROR_PREVIEW_LENGTH = 80;
/** Quick-pick presets; users may also type any count from 1 to AI_COUNT_MAX. */
export const AI_COUNT_OPTIONS = [1, 2, 3, 5] as const;
export const AI_DIFFICULTIES: { id: AIDifficulty; label: string; hint: string }[] = [
  { id: 'basic', label: '基礎', hint: '基本觀念與定義' },
  { id: 'medium', label: '中等', hint: '需要一步推理或應用' },
  { id: 'advanced', label: '進階', hint: '跨概念整合與會考鑑別題' },
];

export function presetFor(id: AIProviderId): AIProviderPreset {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[AI_PROVIDERS.length - 1];
}

export function normalizeAIConfig(raw: unknown): AIConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AI_CONFIG };
  const obj = raw as Partial<AIConfig>;
  const ids = AI_PROVIDERS.map((p) => p.id) as string[];
  const provider = ids.includes(String(obj.provider)) ? (obj.provider as AIProviderId) : DEFAULT_AI_CONFIG.provider;
  const preset = presetFor(provider);
  return {
    provider,
    baseUrl: typeof obj.baseUrl === 'string' ? obj.baseUrl.trim() : preset.baseUrl,
    model: typeof obj.model === 'string' ? obj.model.trim() : preset.defaultModel,
    apiKey: typeof obj.apiKey === 'string' ? obj.apiKey.trim() : '',
    timeoutSec: normalizeAITimeout(obj.timeoutSec, DEFAULT_AI_TIMEOUT_SEC),
  };
}

export function validateAIConfig(config: AIConfig): string | null {
  if (!config.baseUrl.trim()) return '請填寫 API 端點網址';
  let url: URL;
  try {
    url = new URL(config.baseUrl.trim());
  } catch {
    return 'API 端點網址格式不正確';
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '10.0.2.2';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    return 'API 端點需使用 https（本機 localhost 可用 http）';
  }
  if (!config.model.trim()) return '請填寫模型名稱';
  if (config.provider !== 'custom' && !config.apiKey.trim()) return '請填寫 API 金鑰';
  if (
    !Number.isInteger(config.timeoutSec) ||
    config.timeoutSec < AI_TIMEOUT_MIN ||
    config.timeoutSec > AI_TIMEOUT_MAX
  ) {
    return `逾時時間需為 ${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 的整數秒數`;
  }
  return null;
}

/**
 * Format an HTTP error from an OpenAI-compatible provider. Keep the actual
 * provider error message (including code/type and non-JSON response bodies)
 * instead of reducing it to a short generic message; very large bodies are
 * capped so the expandable error panel stays responsive.
 */
export function formatAIHttpError(bodyText: string, status: number): string {
  const raw = String(bodyText ?? '').replace(/\r\n?/g, '\n').trim();
  let detail = '';
  if (raw) {
    try {
      const data: unknown = JSON.parse(raw);
      if (data && typeof data === 'object') {
        const obj = data as Record<string, unknown>;
        const error = obj.error;
        if (typeof error === 'string' && error.trim()) {
          detail = error;
        } else if (error && typeof error === 'object') {
          const err = error as Record<string, unknown>;
          const message = typeof err.message === 'string' ? err.message.trim() : '';
          const extras = [err.type, err.code]
            .map((v) => (typeof v === 'string' ? v.trim() : ''))
            .filter((v) => v && !message.toLowerCase().includes(v.toLowerCase()));
          if (message) detail = extras.length ? `${message}（${extras.join(' / ')}）` : message;
          else if (extras.length) detail = extras.join(' / ');
        } else if (typeof obj.message === 'string' && obj.message.trim()) {
          detail = obj.message;
        }
      }
      if (!detail) detail = raw;
    } catch {
      detail = raw;
    }
  }
  detail = detail
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (detail.length > AI_ERROR_DETAIL_MAX) {
    detail = `${detail.slice(0, AI_ERROR_DETAIL_MAX)}…（錯誤訊息過長，已截斷）`;
  }
  return `AI 服務回應錯誤（HTTP ${status}）${detail ? `：${detail}` : ''}`;
}

/** Long/multi-line AI errors start collapsed with an expand toggle. */
export function isExpandableAIError(message: string): boolean {
  return message.length > AI_ERROR_PREVIEW_LENGTH || message.includes('\n');
}

/**
 * Extract a readable description from fetch/network errors without losing the
 * underlying cause (e.g. React Native's `TypeError: Network request failed`
 * or a browser's `TypeError: Failed to fetch` / nested `cause`).
 */
export function describeAIError(error: unknown): string {
  if (error == null) return '';
  if (typeof error !== 'object') return String(error).trim();
  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current != null && !seen.has(current); depth += 1) {
    seen.add(current);
    if (typeof current !== 'object') {
      const text = String(current).trim();
      if (text && !parts.includes(text)) parts.push(text);
      break;
    }
    const obj = current as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const message = typeof obj.message === 'string' ? obj.message.trim() : '';
    const code =
      typeof obj.code === 'string' || typeof obj.code === 'number' ? String(obj.code).trim() : '';
    let line = '';
    if (message) {
      line = name && name !== 'Error' && !message.startsWith(`${name}:`) ? `${name}: ${message}` : message;
    } else if (name) {
      line = name;
    }
    if (code && !line.includes(code)) line += `（${code}）`;
    if (line && !parts.includes(line)) parts.push(line);
    current = (obj as { cause?: unknown }).cause;
  }
  return parts.join('\n');
}

/**
 * True for AbortError / Expo fetch cancellations. Expo SDK's `fetch` wraps
 * native cancellations as `FetchError: fetch failed: Fetch request has been
 * canceled` (not an `AbortError`), so check both the error and its cause text.
 */
export function isAIAbortError(error: unknown): boolean {
  const normalizedName =
    error && typeof error === 'object' && 'name' in error ? String((error as { name?: unknown }).name ?? '') : '';
  if (normalizedName.toLowerCase() === 'aborterror') return true;
  const detail = describeAIError(error).toLowerCase();
  return (
    detail.includes('aborterror') ||
    detail.includes('fetch request has been canceled') ||
    detail.includes('the operation was aborted') ||
    detail.includes('request has been aborted')
  );
}

/** Build a user-facing connection/timeout message while keeping raw details. */
export function formatAIRequestError(
  error: unknown,
  endpoint: string,
  timedOut = false,
  timeoutSec: number = DEFAULT_AI_TIMEOUT_SEC,
): string {
  const detail = describeAIError(error);
  const timeout = normalizeAITimeout(timeoutSec, DEFAULT_AI_TIMEOUT_SEC);
  if (timedOut || isAIAbortError(error)) {
    return [
      `AI 服務回應逾時（${timeout} 秒），尚未收到端點回應。`,
      '請確認網路、API 端點網址與模型是否可用，或稍後再試。',
      detail ? `原始錯誤：${detail}` : '',
      `請求端點：${endpoint}`,
    ]
      .filter(Boolean)
      .join('\n');
  }
  return [
    `無法連線到 AI 服務${detail ? `：${detail}` : ''}`,
    '請確認網路、API 端點網址，以及該端點是否允許 App／瀏覽器直接呼叫（CORS）。',
    `請求端點：${endpoint}`,
  ].join('\n');
}

export type AIQuestionOptions = {
  subjectId: string;
  topic: string;
  count: number;
  difficulty: AIDifficulty;
  /** Optional free-form instructions appended to the prompt (e.g. style/focus). */
  extraPrompt?: string;
};

/**
 * Parse a user-entered question count (digits only). Returns null unless it is
 * an integer between AI_COUNT_MIN and AI_COUNT_MAX.
 */
export function parseAICount(value: string | number): number | null {
  const text = String(value ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const count = Number(text);
  return count >= AI_COUNT_MIN && count <= AI_COUNT_MAX ? count : null;
}

/**
 * Parse a user-entered timeout in seconds (digits only). Returns null unless it
 * is an integer between AI_TIMEOUT_MIN and AI_TIMEOUT_MAX.
 */
export function parseAITimeout(value: string | number): number | null {
  const text = String(value ?? '').trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const seconds = Number(text);
  return seconds >= AI_TIMEOUT_MIN && seconds <= AI_TIMEOUT_MAX ? seconds : null;
}

/** Normalize a timeout value for config storage; clamps into the allowed range. */
export function normalizeAITimeout(value: unknown, fallback = DEFAULT_AI_TIMEOUT_SEC): number {
  const n = typeof value === 'number' ? Math.floor(value) : Number(String(value ?? '').trim());
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(AI_TIMEOUT_MAX, Math.max(AI_TIMEOUT_MIN, n));
}

/** Normalize a numeric count for prompts/parsing; clamps into the allowed range. */
export function normalizeAICount(value: unknown, fallback = 3): number {
  const n = typeof value === 'number' ? Math.floor(value) : Number(String(value ?? '').trim());
  if (!Number.isFinite(n)) return fallback;
  return Math.min(AI_COUNT_MAX, Math.max(AI_COUNT_MIN, n));
}

/** Format selected chapter titles into the prompt/topic scope string. */
export function formatAIChapterScope(chapters: { title: string }[]): string {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const ch of chapters) {
    const title = String(ch?.title ?? '').trim();
    if (!title || seen.has(title)) continue;
    seen.add(title);
    titles.push(title);
  }
  return titles.join('、').slice(0, AI_TOPIC_MAX);
}

export function difficultyLabel(d: AIDifficulty): string {
  return AI_DIFFICULTIES.find((x) => x.id === d)?.label ?? '中等';
}

export function normalizeAIQuestionOptions(opts: AIQuestionOptions): AIQuestionOptions {
  return {
    subjectId: subjectMap[opts.subjectId] ? opts.subjectId : 'chinese',
    topic: opts.topic.trim().slice(0, AI_TOPIC_MAX),
    count: normalizeAICount(opts.count, 1),
    difficulty: ['basic', 'medium', 'advanced'].includes(opts.difficulty) ? opts.difficulty : 'medium',
    extraPrompt:
      typeof opts.extraPrompt === 'string'
        ? opts.extraPrompt.replace(/\r\n?/g, '\n').trim().slice(0, AI_EXTRA_PROMPT_MAX)
        : '',
  };
}

export function buildAIQuestionPrompt(opts: AIQuestionOptions): { system: string; user: string } {
  const o = normalizeAIQuestionOptions(opts);
  const subject = subjectMap[o.subjectId];
  const system =
    '你是臺灣國中教育會考（108 課綱）的命題老師。請依指定科目、範圍與難度，命製四選一的單選題。' +
    '每題只有一個正確答案，三個誘答選項必須合理且對應常見迷思；題目與解析使用繁體中文（英語科可含英文題幹）。' +
    '不要抄襲歷屆試題或教科書原文。若使用者提供「其他提示」，請在不違反上述規則與 JSON 格式的前提下融入出題。' +
    '若題目需要圖形（例如幾何圖形、座標圖、數線、統計圖、實驗裝置或流程示意圖），可在該題加入 "figure" 欄位；不需要時省略。' +
    'figure 格式：{"kind":"diagram","width":320,"height":200,"alt":"圖形簡述","caption":"圖(一)","elements":[...]}。' +
    'elements 支援：' +
    '{"type":"line","x1":0,"y1":0,"x2":100,"y2":0,"stroke":"ink","strokeWidth":1.5,"dash":false}（箭頭用 "type":"arrow"）；' +
    '{"type":"polyline","points":[{"x":x,"y":y},{"x":x,"y":y}],"closed":false,"fill":"none","stroke":"ink","strokeWidth":2,"dash":false}；' +
    '{"type":"rect","x":10,"y":10,"width":60,"height":40,"rx":0,"fill":"none","stroke":"ink","strokeWidth":1.5,"dash":false}；' +
    '{"type":"circle","cx":80,"cy":60,"r":30,"fill":"none","stroke":"ink","strokeWidth":1.5,"dash":false}；' +
    '{"type":"text","x":20,"y":20,"text":"A","size":12,"anchor":"start","color":"ink","bold":false}。' +
    '顏色只可用：ink、muted、grid、brand、accent、blue、green、red、orange、yellow、paper、none。' +
    '座標原點在左上、x 向右、y 向下，所有座標需落在 width×height 範圍內；最多 60 個元素、每個 polyline 最多 60 點、text 最多 20 字；' +
    '請用簡單線條與文字清楚構圖，不要使用外部圖片、HTML、SVG 字串或網址。' +
    '若使用者的「其他提示」要求畫圖／附圖，務必為相關題目加入 figure；若無需附圖則不要硬加。' +
    '題目、選項、解析、圖形文字與其他提示的回應內容也必須遵守：' + AI_PLAIN_TEXT_INSTRUCTION +
    '只輸出一個有效 JSON 物件，不要 markdown、不要程式碼區塊、不要多餘說明。';
  const extraPromptLine = o.extraPrompt ? `其他提示：${o.extraPrompt}\n` : '';
  const user =
    `科目：${subject?.name ?? o.subjectId}\n` +
    `範圍／主題：${o.topic || '依 108 課綱國中階段該科核心觀念'}\n` +
    `難度：${difficultyLabel(o.difficulty)}\n` +
    `題數：${o.count}\n` +
    extraPromptLine +
    '請輸出 JSON 格式：{"questions":[{"question":"題幹","options":["選項A","選項B","選項C","選項D"],"answer":0,"explanation":"詳解"}]}；需要附圖的題目可加 "figure" 欄位（格式見系統指示）。\n' +
    '規則：options 必須恰好 4 個非空字串；answer 是正確選項的索引（0=A、1=B、2=C、3=D）；' +
    'explanation 要說明為何正確以及關鍵觀念；每題不要重複。';
  return { system, user };
}

/** Extract assistant text from an OpenAI-compatible Chat Completions response. */
export function extractAIContent(payload: unknown): string {
  if (!payload || typeof payload !== 'object') throw new Error('AI 回應格式不正確');
  const obj = payload as Record<string, unknown>;
  const choices = obj.choices;
  if (Array.isArray(choices) && choices.length) {
    const first = choices[0] as Record<string, unknown>;
    const message = first.message as Record<string, unknown> | undefined;
    const content = message?.content;
    if (typeof content === 'string' && content.trim()) return content;
    if (Array.isArray(content)) {
      const text = content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (part && typeof part === 'object') {
            const p = part as Record<string, unknown>;
            return typeof p.text === 'string' ? p.text : '';
          }
          return '';
        })
        .join('');
      if (text.trim()) return text;
    }
    if (typeof first.text === 'string' && first.text.trim()) return first.text;
  }
  // A few compatible providers return the parsed object directly.
  if (Array.isArray(obj.questions)) return JSON.stringify(obj);
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) return obj.output_text;
  throw new Error('AI 回應沒有可讀取的內容，請確認模型與端點是否支援 Chat Completions');
}

function stripCodeFence(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
}

function parseJSONLoose(text: string): unknown {
  const cleaned = stripCodeFence(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    // Fall back to the first JSON object/array embedded in surrounding prose.
    const starts = [cleaned.indexOf('{'), cleaned.indexOf('[')].filter((i) => i >= 0);
    if (starts.length) {
      const start = Math.min(...starts);
      const open = cleaned[start];
      const close = open === '{' ? '}' : ']';
      const end = cleaned.lastIndexOf(close);
      if (end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          // handled below
        }
      }
    }
    throw new Error('AI 回傳的內容不是有效 JSON，請再試一次');
  }
}

function answerToIndex(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3) return value;
  if (typeof value === 'string') {
    const s = value.trim().toUpperCase();
    if (/^[A-D]$/.test(s)) return s.charCodeAt(0) - 65;
    if (/^[0-3]$/.test(s)) return Number(s);
    const m = /^([A-D])(?:[\.、:：)）]|\s|$)/.exec(s);
    if (m) return m[1].charCodeAt(0) - 65;
  }
  return null;
}

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function plainSingleLine(value: string): string {
  return toPlainAIText(value).replace(/[ \t]*\n+[ \t]*/g, ' ').trim();
}

/** Parse and validate model output into at most `count` custom-question inputs. */
export function parseAIQuestions(content: string, opts: {
  subjectId: string;
  model: string;
  count?: number;
}): CustomQuestionInput[] {
  if (!subjectMap[opts.subjectId]) throw new Error('請選擇有效的科目');
  const parsed = parseJSONLoose(content);
  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown }).questions)
      ? ((parsed as { questions: unknown[] }).questions)
      : parsed && typeof parsed === 'object' && 'question' in parsed
        ? [parsed]
        : [];
  const limit = normalizeAICount(opts.count ?? rawList.length, 1);
  const out: CustomQuestionInput[] = [];
  for (const raw of rawList) {
    if (out.length >= limit) break;
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Record<string, unknown>;
    const question = plainSingleLine(cleanString(o.question) || cleanString(o.stem));
    const rawOptions = Array.isArray(o.options) ? o.options : [];
    const options = rawOptions.map((x) => plainSingleLine(cleanString(x)));
    const answer = answerToIndex(o.answer);
    if (!question || options.length !== 4 || options.some((x) => !x) || answer == null) continue;
    const explanation = toPlainAIText(cleanString(o.explanation) || cleanString(o.explain)) || '（AI 未提供解析）';
    const figure = normalizeQuestionFigure(o.figure);
    out.push({
      subjectId: opts.subjectId,
      topic: plainSingleLine(cleanString(o.topic)),
      question,
      options,
      answer,
      explanation,
      ...(figure ? { figure } : {}),
      source: 'ai',
      model: opts.model,
    });
  }
  if (!out.length) throw new Error('AI 沒有產出格式正確的題目，請調整模型或再試一次');
  return out;
}
