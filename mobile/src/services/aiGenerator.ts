/**
 * AI question generation service (OpenAI-compatible Chat Completions).
 * The user's endpoint/model/API key are stored only on this device under
 * `capreview.ai.v1` (never synced) and requests go directly to the provider.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  AI_TOPIC_MAX,
  DEFAULT_AI_CONFIG,
  DEFAULT_AI_TIMEOUT_SEC,
  buildAIQuestionPrompt,
  extractAIContent,
  formatAIHttpError,
  formatAIRequestError,
  normalizeAIConfig,
  normalizeAICount,
  normalizeAITimeout,
  parseAIQuestions,
  validateAIConfig,
  type AIConfig,
  type AIQuestionOptions,
} from '@/lib/aiQuestions';
import type { CustomQuestionInput } from '@/lib/core';

export const AI_STORAGE_KEY = 'capreview.ai.v1';

export function formatAIEndpoint(baseUrl: string): string {
  try {
    const url = new URL(baseUrl);
    return `${url.protocol}//${url.host}${url.pathname}`;
  } catch {
    return baseUrl;
  }
}

export async function loadAIConfig(): Promise<AIConfig> {
  try {
    const raw = await AsyncStorage.getItem(AI_STORAGE_KEY);
    if (raw) return normalizeAIConfig(JSON.parse(raw));
  } catch {
    // fall through to defaults
  }
  return { ...DEFAULT_AI_CONFIG };
}

export async function saveAIConfig(config: AIConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(AI_STORAGE_KEY, JSON.stringify(normalizeAIConfig(config)));
  } catch {
    // preference persistence is best-effort
  }
}

/**
 * Ask the configured OpenAI-compatible provider for questions.
 * Throws Error with a Chinese user-facing message on any failure.
 */
export async function generateAIQuestions(
  config: AIConfig,
  opts: AIQuestionOptions,
): Promise<CustomQuestionInput[]> {
  const cfg = normalizeAIConfig(config);
  const validation = validateAIConfig(cfg);
  if (validation) throw new Error(validation);
  const prompt = buildAIQuestionPrompt(opts);
  const count = normalizeAICount(opts.count, 1);

  const endpoint = formatAIEndpoint(cfg.baseUrl);
  const timeoutSec = normalizeAITimeout(cfg.timeoutSec, DEFAULT_AI_TIMEOUT_SEC);
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutSec * 1000);
  let res: Response;
  try {
    res = await fetch(cfg.baseUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
        temperature: 0.7,
        stream: false,
      }),
    });
  } catch (err) {
    clearTimeout(timer);
    throw new Error(formatAIRequestError(err, endpoint, timedOut, timeoutSec));
  }
  clearTimeout(timer);

  const rawText = await res.text();
  if (!res.ok) throw new Error(formatAIHttpError(rawText, res.status));
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error('AI 服務回傳的不是 JSON，請確認端點是否為 Chat Completions API');
  }
  const content = extractAIContent(data);
  const questions = parseAIQuestions(content, { subjectId: opts.subjectId, model: cfg.model, count });
  const topic = opts.topic.trim().slice(0, AI_TOPIC_MAX);
  return questions.map((q) => ({ ...q, topic: q.topic || topic }));
}
