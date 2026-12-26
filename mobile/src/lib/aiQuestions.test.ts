import { describe, expect, test } from 'bun:test';

import {
  AI_PROVIDERS,
  DEFAULT_AI_CONFIG,
  buildAIQuestionPrompt,
  extractAIContent,
  normalizeAIConfig,
  parseAIQuestions,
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
    });
    expect(normalizeAIConfig({ provider: 'deepseek' })).toEqual({
      provider: 'deepseek',
      baseUrl: 'https://api.deepseek.com/chat/completions',
      model: 'deepseek-chat',
      apiKey: '',
    });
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
    expect(user).toContain('科目：數學');
    expect(user).toContain('範圍／主題：七年級 一元一次方程式');
    expect(user).toContain('難度：進階');
    expect(user).toContain('題數：5'); // clamped to 5
    expect(user).toContain('"questions"');
    expect(user).toContain('answer');
    const fallback = buildAIQuestionPrompt({ subjectId: 'unknown', topic: '  ', count: 0, difficulty: 'medium' });
    expect(fallback.user).toContain('科目：國語文');
    expect(fallback.user).toContain('108 課綱國中階段該科核心觀念');
    expect(fallback.user).toContain('題數：1');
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
});
