/**
 * Ask-AI tutor service using the same OpenAI-compatible Chat Completions
 * configuration (`capreview.ai.v1`) as AI question generation. Requests go
 * directly from the device to the provider; API keys are never sent to CAPReview.
 */
import {
  DEFAULT_AI_TIMEOUT_SEC,
  extractAIContent,
  formatAIHttpError,
  formatAIRequestError,
  normalizeAIConfig,
  normalizeAITimeout,
  validateAIConfig,
  type AIConfig,
} from '@/lib/aiQuestions';
import { toPlainAIText } from '@/lib/aiText';
import {
  buildAIAskRequest,
  normalizeAskQuestion,
  type AIAskContext,
  type AIAskMessage,
} from '@/lib/aiAsk';
import { formatAIEndpoint } from '@/services/aiGenerator';

export type AIAskOptions = {
  context: AIAskContext;
  history?: AIAskMessage[];
  question: string;
};

/**
 * Send a tutoring question to the configured AI provider and return the
 * assistant text. Throws Error with a Chinese user-facing message on failure.
 */
export async function askAI(config: AIConfig, opts: AIAskOptions): Promise<string> {
  const cfg = normalizeAIConfig(config);
  const validation = validateAIConfig(cfg);
  if (validation) throw new Error(validation);
  const question = normalizeAskQuestion(opts.question);
  if (!question) throw new Error('請先輸入想問的問題');
  const prompt = buildAIAskRequest(opts.context, opts.history, question);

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
          ...prompt.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
        temperature: 0.4,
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
  const content = toPlainAIText(extractAIContent(data));
  if (!content) throw new Error('AI 回覆內容是空的，請再試一次');
  return content;
}
