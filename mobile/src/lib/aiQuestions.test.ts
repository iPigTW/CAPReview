import { describe, expect, test } from 'bun:test';

import {
  AI_COUNT_MAX,
  AI_COUNT_MIN,
  AI_ERROR_DETAIL_MAX,
  AI_ERROR_PREVIEW_LENGTH,
  AI_EXTRA_PROMPT_MAX,
  AI_PROVIDERS,
  AI_TIMEOUT_MAX,
  AI_TIMEOUT_MIN,
  DEFAULT_AI_CONFIG,
  DEFAULT_AI_TIMEOUT_SEC,
  buildAIQuestionPrompt,
  describeAIError,
  extractAIContent,
  formatAIChapterScope,
  formatAIHttpError,
  formatAIRequestError,
  isAIAbortError,
  isExpandableAIError,
  normalizeAIConfig,
  normalizeAICount,
  normalizeAIQuestionOptions,
  normalizeAITimeout,
  parseAICount,
  parseAIQuestions,
  parseAITimeout,
  presetFor,
  validateAIConfig,
  type AIConfig,
} from './aiQuestions';

describe('AI question helpers', () => {
  test('provider presets cover OpenAI-compatible providers and normalize config', () => {
    expect(AI_PROVIDERS.map((p) => p.id)).toEqual(['openai', 'deepseek', 'gemini', 'openrouter', 'groq', 'custom']);
    for (const p of AI_PROVIDERS) {
      expect(p.label.length).toBeGreaterThan(0);
      if (p.id !== 'custom') {
        expect(p.baseUrl.startsWith('https://')).toBe(true);
        expect(p.baseUrl.endsWith('/chat/completions') || p.baseUrl.endsWith('/openai/chat/completions')).toBe(true);
        expect(p.defaultModel.length).toBeGreaterThan(0);
      }
    }
    expect(presetFor('deepseek').baseUrl).toContain('api.deepseek.com');
    expect(presetFor('unknown' as never).id).toBe('custom');

    expect(normalizeAIConfig(null)).toEqual(DEFAULT_AI_CONFIG);
    expect(normalizeAIConfig({ provider: 'nope', baseUrl: ' https://x.test/v1 ', model: ' m1 ', apiKey: ' k ' })).toEqual({
      provider: 'openai',
      baseUrl: 'https://x.test/v1',
      model: 'm1',
      apiKey: 'k',
      timeoutSec: 90,
    });
    expect(normalizeAIConfig({ provider: 'deepseek', timeoutSec: 180 })).toEqual({
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com/chat/completions',
      model: 'deepseek-chat',
      apiKey: '',
      timeoutSec: 180,
    });
    expect(normalizeAIConfig({ timeoutSec: 'abc' }).timeoutSec).toBe(DEFAULT_AI_TIMEOUT_SEC);
    expect(normalizeAIConfig({ timeoutSec: 5 }).timeoutSec).toBe(AI_TIMEOUT_MIN);
    expect(normalizeAIConfig({ timeoutSec: 999 }).timeoutSec).toBe(AI_TIMEOUT_MAX);
  });

  test('validateAIConfig checks URL scheme, localhost exception, model and key', () => {
    const base: AIConfig = { ...DEFAULT_AI_CONFIG, apiKey: 'sk-test' };
    expect(validateAIConfig(base)).toBeNull();
    expect(validateAIConfig({ ...base, baseUrl: '' })).toBe('請填寫 API 端點網址');
    expect(validateAIConfig({ ...base, baseUrl: 'not-a-url' })).toBe('API 端點網址格式不正確');
    expect(validateAIConfig({ ...base, baseUrl: 'http://api.openai.com/v1/chat/completions' })).toContain('https');
    expect(validateAIConfig({ ...base, baseUrl: 'http://localhost:11434/v1/chat/completions' })).toBeNull();
    expect(validateAIConfig({ ...base, baseUrl: 'http://10.0.2.2:11434/v1/chat/completions' })).toBeNull();
    expect(validateAIConfig({ ...base, baseUrl: 'http://127.0.0.1:1234/v1/chat/completions' })).toBeNull();
    expect(validateAIConfig({ ...base, model: '   ' })).toBe('請填寫模型名稱');
    expect(validateAIConfig({ ...base, apiKey: '' })).toBe('請填寫 API 金鑰');
    expect(validateAIConfig({ ...base, provider: 'custom', baseUrl: 'http://localhost:11434/v1/chat/completions', apiKey: '' })).toBeNull();
    expect(validateAIConfig({ ...base, timeoutSec: 120 })).toBeNull();
    expect(validateAIConfig({ ...base, timeoutSec: AI_TIMEOUT_MAX })).toBeNull();
    expect(validateAIConfig({ ...base, timeoutSec: 5 })).toBe(`逾時時間需為 ${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 的整數秒數`);
    expect(validateAIConfig({ ...base, timeoutSec: 601 })).toBe(`逾時時間需為 ${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 的整數秒數`);
    expect(validateAIConfig({ ...base, timeoutSec: 90.5 })).toBe(`逾時時間需為 ${AI_TIMEOUT_MIN}–${AI_TIMEOUT_MAX} 的整數秒數`);
  });

  test('custom AI timeout input parses 10–600 seconds and normalizes values', () => {
    expect(parseAITimeout('10')).toBe(10);
    expect(parseAITimeout('120')).toBe(120);
    expect(parseAITimeout('600')).toBe(600);
    expect(parseAITimeout(' 180 ')).toBe(180);
    expect(parseAITimeout('9')).toBeNull();
    expect(parseAITimeout('601')).toBeNull();
    expect(parseAITimeout('')).toBeNull();
    expect(parseAITimeout('1.5')).toBeNull();
    expect(parseAITimeout('abc')).toBeNull();
    expect(normalizeAITimeout(120)).toBe(120);
    expect(normalizeAITimeout(999)).toBe(AI_TIMEOUT_MAX);
    expect(normalizeAITimeout(3)).toBe(AI_TIMEOUT_MIN);
    expect(normalizeAITimeout('180')).toBe(180);
    expect(normalizeAITimeout('abc', 90)).toBe(90);
  });

  test('formatAIHttpError keeps full provider details and marks long errors expandable', () => {
    expect(formatAIHttpError('{"error":{"message":"invalid api key"}}', 401)).toBe(
      'AI 服務回應錯誤（HTTP 401）：invalid api key',
    );
    expect(
      formatAIHttpError(
        '{"error":{"message":"model not found","type":"invalid_request_error","code":"model_not_found"}}',
        404,
      ),
    ).toBe('AI 服務回應錯誤（HTTP 404）：model not found（invalid_request_error / model_not_found）');
    expect(formatAIHttpError('{"message":"bad request"}', 400)).toBe('AI 服務回應錯誤（HTTP 400）：bad request');
    expect(formatAIHttpError('<html>\n  502 Bad Gateway\n</html>', 502)).toBe(
      'AI 服務回應錯誤（HTTP 502）：<html>\n502 Bad Gateway\n</html>',
    );
    expect(formatAIHttpError('', 500)).toBe('AI 服務回應錯誤（HTTP 500）');
    const longDetail = 'detail-' + 'x'.repeat(AI_ERROR_DETAIL_MAX + 50);
    const longError = formatAIHttpError(JSON.stringify({ error: { message: longDetail } }), 500);
    expect(longError).toContain('錯誤訊息過長，已截斷');
    expect(longError.length).toBeLessThan(AI_ERROR_DETAIL_MAX + 60);
    expect(isExpandableAIError('請填寫 API 金鑰')).toBe(false);
    expect(isExpandableAIError('x'.repeat(AI_ERROR_PREVIEW_LENGTH + 1))).toBe(true);
    expect(isExpandableAIError('line 1\nline 2')).toBe(true);
  });

  test('describeAIError keeps underlying fetch error and nested cause details', () => {
    expect(describeAIError(new TypeError('Network request failed'))).toBe('TypeError: Network request failed');
    const inner = new Error('connect ECONNREFUSED');
    const outer = Object.assign(new TypeError('fetch failed'), { cause: inner });
    expect(describeAIError(outer)).toBe('TypeError: fetch failed\nconnect ECONNREFUSED');
    expect(describeAIError({ name: 'Error', message: 'boom', code: 'ECONNRESET' })).toBe('boom（ECONNRESET）');
    expect(describeAIError(new TypeError('TypeError: Failed to fetch'))).toBe('TypeError: Failed to fetch');
    expect(describeAIError('自訂錯誤')).toBe('自訂錯誤');
    expect(describeAIError(null)).toBe('');
    expect(describeAIError({})).toBe('');
  });

  test('Expo fetch cancellation is classified as a timeout with raw detail', () => {
    const expoCanceled = new Error('fetch failed: Fetch request has been canceled');
    expect(isAIAbortError(expoCanceled)).toBe(true);
    expect(isAIAbortError(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true);
    expect(isAIAbortError({ message: 'The operation was aborted.' })).toBe(true);
    expect(isAIAbortError(new TypeError('Network request failed'))).toBe(false);
    const endpoint = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
    const timeoutMessage = formatAIRequestError(expoCanceled, endpoint, true);
    expect(timeoutMessage).toContain('AI 服務回應逾時（90 秒），尚未收到端點回應。');
    expect(timeoutMessage).toContain('原始錯誤：fetch failed: Fetch request has been canceled');
    expect(timeoutMessage).toContain(`請求端點：${endpoint}`);
    expect(isExpandableAIError(timeoutMessage)).toBe(true);
    expect(formatAIRequestError(expoCanceled, endpoint, true, 180)).toContain(
      'AI 服務回應逾時（180 秒），尚未收到端點回應。',
    );
    expect(formatAIRequestError(expoCanceled, endpoint, false, 240)).toContain(
      'AI 服務回應逾時（240 秒），尚未收到端點回應。',
    );
    const networkMessage = formatAIRequestError(new TypeError('Network request failed'), endpoint);
    expect(networkMessage).toContain('無法連線到 AI 服務：TypeError: Network request failed');
    expect(networkMessage).toContain(`請求端點：${endpoint}`);
  });

  test('buildAIQuestionPrompt contains subject, range, difficulty, count and JSON contract', () => {
    const { system, user } = buildAIQuestionPrompt({
      subjectId: 'math',
      topic: '七年級 一元一次方程式',
      count: 99,
      difficulty: 'advanced',
    });
    expect(system).toContain('108 課綱');
    expect(system).toContain('只輸出一個有效 JSON');
    expect(system).toContain('"figure"');
    expect(system).toContain('不要使用 Markdown');
    expect(system).toContain('LaTeX');
    expect(system).toContain('polyline');
    expect(system).toContain('箭頭用');
    expect(user).toContain('figure');
    expect(user).toContain('科目：數學');
    expect(user).toContain('範圍／主題：七年級 一元一次方程式');
    expect(user).toContain('難度：進階');
    expect(user).toContain('題數：20'); // clamped to AI_COUNT_MAX
    expect(user).toContain('"questions"');
    expect(user).toContain('answer');
    const fallback = buildAIQuestionPrompt({ subjectId: 'unknown', topic: '  ', count: 0, difficulty: 'medium' });
    expect(fallback.user).toContain('科目：國語文');
    expect(fallback.user).toContain('108 課綱國中階段該科核心觀念');
    expect(fallback.user).toContain('題數：1');
    expect(fallback.user).not.toContain('其他提示：');
  });

  test('extra prompt is optional, trimmed, capped and included in the user prompt', () => {
    const withExtra = buildAIQuestionPrompt({
      subjectId: 'math',
      topic: '一元一次方程式',
      count: 2,
      difficulty: 'medium',
      extraPrompt: '  多用生活情境題，\r\n並加強計算步驟  ',
    });
    expect(withExtra.system).toContain('其他提示');
    expect(withExtra.user).toContain('其他提示：多用生活情境題，\n並加強計算步驟');
    const normalized = normalizeAIQuestionOptions({
      subjectId: 'math',
      topic: '',
      count: 1,
      difficulty: 'basic',
      extraPrompt: '字'.repeat(AI_EXTRA_PROMPT_MAX + 80),
    });
    expect(normalized.extraPrompt?.length).toBe(AI_EXTRA_PROMPT_MAX);
    const blank = normalizeAIQuestionOptions({
      subjectId: 'math',
      topic: '',
      count: 1,
      difficulty: 'basic',
      extraPrompt: '   ',
    });
    expect(blank.extraPrompt).toBe('');
  });

  test('custom AI count input parses 1–20 and normalizes/clamps values', () => {
    expect(AI_COUNT_MIN).toBe(1);
    expect(AI_COUNT_MAX).toBe(20);
    expect(parseAICount('1')).toBe(1);
    expect(parseAICount('7')).toBe(7);
    expect(parseAICount('20')).toBe(20);
    expect(parseAICount(' 12 ')).toBe(12);
    expect(parseAICount('0')).toBeNull();
    expect(parseAICount('21')).toBeNull();
    expect(parseAICount('')).toBeNull();
    expect(parseAICount('1.5')).toBeNull();
    expect(parseAICount('abc')).toBeNull();
    expect(parseAICount('-3')).toBeNull();
    expect(normalizeAICount(7)).toBe(7);
    expect(normalizeAICount(99)).toBe(20);
    expect(normalizeAICount(0)).toBe(1);
    expect(normalizeAICount('12')).toBe(12);
    expect(normalizeAICount('abc', 3)).toBe(3);
    expect(
      normalizeAIQuestionOptions({ subjectId: 'math', topic: '', count: 15, difficulty: 'medium' }).count,
    ).toBe(15);
    const prompt = buildAIQuestionPrompt({ subjectId: 'math', topic: '', count: 7, difficulty: 'medium' });
    expect(prompt.user).toContain('題數：7');
    // parseAIQuestions uses the same 1–20 limit for custom counts.
    const seven = JSON.stringify({
      questions: Array.from({ length: 8 }, (_, i) => ({
        question: `題目 ${i + 1}`,
        options: ['甲', '乙', '丙', '丁'],
        answer: 0,
        explanation: '解析',
      })),
    });
    expect(parseAIQuestions(seven, { subjectId: 'math', model: 'm', count: 7 })).toHaveLength(7);
  });

  test('formatAIChapterScope joins selected chapters and feeds the prompt scope', () => {
    expect(formatAIChapterScope([])).toBe('');
    expect(
      formatAIChapterScope([
        { title: ' 數與數線 ' },
        { title: '' },
        { title: '一元一次方程式' },
        { title: '數與數線' },
      ]),
    ).toBe('數與數線、一元一次方程式');
    expect(formatAIChapterScope([{ title: '題'.repeat(150) }])).toHaveLength(120);
    const scope = formatAIChapterScope([{ title: '數與數線' }, { title: '一元一次方程式' }]);
    const { user } = buildAIQuestionPrompt({
      subjectId: 'math',
      topic: scope,
      count: 4,
      difficulty: 'basic',
    });
    expect(user).toContain('範圍／主題：數與數線、一元一次方程式');
  });

  test('extractAIContent supports Chat Completions string, content parts and direct questions', () => {
    expect(extractAIContent({ choices: [{ message: { content: 'hello' } }] })).toBe('hello');
    expect(
      extractAIContent({ choices: [{ message: { content: [{ type: 'text', text: 'part1 ' }, { type: 'text', text: 'part2' }] } }] }),
    ).toBe('part1 part2');
    expect(extractAIContent({ choices: [{ text: 'legacy text' }] })).toBe('legacy text');
    expect(extractAIContent({ questions: [] })).toBe('{"questions":[]}');
    expect(extractAIContent({ output_text: 'plain' })).toBe('plain');
    expect(() => extractAIContent(null)).toThrow('AI 回應格式不正確');
    expect(() => extractAIContent({ choices: [] })).toThrow('沒有可讀取的內容');
    expect(() => extractAIContent({ choices: [{ message: { content: '   ' } }] })).toThrow('沒有可讀取的內容');
  });

  test('parseAIQuestions parses fenced JSON, letter/index answers and filters invalid items', () => {
    const content = [
      '```json',
      JSON.stringify({
        questions: [
          {
            question: 'Q1 題幹',
            options: ['A1', 'B1', 'C1', 'D1'],
            answer: 2,
            explanation: '解析一',
          },
          {
            question: 'Q2 題幹',
            options: ['A2', 'B2', 'C2', 'D2'],
            answer: 'B',
            explain: '解析二',
          },
          {
            question: 'Q3 題幹',
            options: ['A3', 'B3', 'C3', 'D3'],
            answer: 'D.',
          },
          {
            question: 'Q4 字母答案',
            options: ['A4', 'B4', 'C4', 'D4'],
            answer: 'a',
          },
          { question: '壞選項', options: ['只有一個'], answer: 0 },
          { question: '答案超出範圍', options: ['A', 'B', 'C', 'D'], answer: 7 },
          { question: ' ', options: ['A', 'B', 'C', 'D'], answer: 0 },
          'not an object',
        ],
      }),
      '```',
    ].join('\n');
    const out = parseAIQuestions(content, { subjectId: 'english', model: 'test-model', count: 4 });
    expect(out).toHaveLength(4);
    expect(out[0]).toEqual({
      subjectId: 'english',
      topic: '',
      question: 'Q1 題幹',
      options: ['A1', 'B1', 'C1', 'D1'],
      answer: 2,
      explanation: '解析一',
      source: 'ai',
      model: 'test-model',
    });
    expect(out[1]).toMatchObject({ answer: 1, explanation: '解析二' });
    expect(out[2]).toMatchObject({ answer: 3, explanation: '（AI 未提供解析）' });
    expect(out[3]).toMatchObject({ answer: 0 });
    // Count clamps the list.
    expect(parseAIQuestions(content, { subjectId: 'english', model: 'm', count: 2 })).toHaveLength(2);
    // Invalid subject throws.
    expect(() => parseAIQuestions(content, { subjectId: 'nope', model: 'm' })).toThrow('請選擇有效的科目');
  });

  test('parseAIQuestions accepts embedded JSON, direct arrays and reports unusable output', () => {
    const embedded =
      '好的，以下是題目：\n{"questions":[{"stem":"嵌入式題幹","options":["一","二","三","四"],"answer":"C","explanation":"因為三"}]}\n祝複習順利';
    const out = parseAIQuestions(embedded, { subjectId: 'chinese', model: 'm' });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ question: '嵌入式題幹', answer: 2, explanation: '因為三' });

    const directArray = JSON.stringify([
      { question: '陣列題', options: ['甲', '乙', '丙', '丁'], answer: '0', explanation: '甲' },
    ]);
    expect(parseAIQuestions(directArray, { subjectId: 'history', model: 'm' })[0]).toMatchObject({
      answer: 0,
      question: '陣列題',
    });

    expect(() => parseAIQuestions('這不是 JSON', { subjectId: 'math', model: 'm' })).toThrow('不是有效 JSON');
    expect(() => parseAIQuestions('{"questions":[]}', { subjectId: 'math', model: 'm' })).toThrow('沒有產出格式正確的題目');
    expect(() => parseAIQuestions('{"questions":[{"question":"x","options":["a","b","c","d"],"answer":"Z"}]}', { subjectId: 'math', model: 'm' })).toThrow('沒有產出格式正確的題目');
  });

  test('parseAIQuestions keeps valid figures and ignores malformed ones', () => {
    const content = JSON.stringify({
      questions: [
        {
          question: '如圖，三角形的高的長度是多少？',
          options: ['3', '4', '5', '6'],
          answer: 'B',
          explanation: '由畢氏定理可得高為 4。',
          figure: {
            kind: 'diagram',
            width: 320,
            height: 200,
            alt: '三角形 ABC 與高 AD',
            caption: '圖(一)',
            elements: [
              { type: 'polyline', points: [[60, 160], [240, 160], [150, 40]], closed: true, fill: 'none', stroke: 'ink', strokeWidth: 2 },
              { type: 'line', x1: 150, y1: 40, x2: 150, y2: 160, stroke: 'blue', strokeWidth: 1.5, dash: true },
              { type: 'text', x: 145, y: 30, text: 'A', size: 12, anchor: 'middle', bold: true },
            ],
          },
        },
        {
          question: '沒有附圖的題目',
          options: ['甲', '乙', '丙', '丁'],
          answer: 0,
          explanation: '解析',
          figure: { width: 320, elements: [{ type: 'script' }] },
        },
      ],
    });
    const out = parseAIQuestions(content, { subjectId: 'math', model: 'm' });
    expect(out).toHaveLength(2);
    expect(out[0].figure).toMatchObject({
      kind: 'diagram',
      width: 320,
      height: 200,
      alt: '三角形 ABC 與高 AD',
      caption: '圖(一)',
    });
    expect(out[0].figure?.elements).toHaveLength(3);
    expect(out[0].figure?.elements[0]).toMatchObject({
      type: 'polyline',
      points: [{ x: 60, y: 160 }, { x: 240, y: 160 }, { x: 150, y: 40 }],
    });
    expect(out[0].figure?.elements[1]).toMatchObject({ type: 'line', stroke: 'blue', dash: true });
    expect(out[1].figure).toBeUndefined();
  });

  test('parseAIQuestions strips Markdown and LaTeX from generated question fields', () => {
    const content = JSON.stringify({
      questions: [
        {
          question: '**化簡** $x^2 + \\frac{1}{2}$ 的值？',
          options: ['$\\frac{3}{2}$', '`2`', '*3*', '4'],
          answer: 0,
          explanation: '- 先平方，再相加。\n- 得到 $\\frac{3}{2}$。',
          topic: '**代數**',
        },
      ],
    });
    const out = parseAIQuestions(content, { subjectId: 'math', model: 'm' });
    expect(out).toHaveLength(1);
    expect(out[0].question).toBe('化簡 x² + 1/2 的值？');
    expect(out[0].options).toEqual(['3/2', '2', '3', '4']);
    expect(out[0].explanation).toBe('• 先平方，再相加。\n• 得到 3/2。');
    expect(out[0].topic).toBe('代數');
  });
});
