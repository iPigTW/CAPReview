import { describe, expect, test } from 'bun:test';

import { AI_PROVIDERS } from './aiQuestions';
import {
  AI_ASK_CONTEXT_MAX,
  AI_ASK_HISTORY_MAX,
  AI_ASK_QUESTION_MAX,
  AI_MODEL_SUGGESTIONS,
  buildAIAskRequest,
  formatAIAskContext,
  normalizeAskHistory,
  normalizeAskQuestion,
  type AIAskContext,
} from './aiAsk';

describe('AI ask helper', () => {
  test('model suggestions cover every provider preset', () => {
    for (const p of AI_PROVIDERS) {
      expect(Array.isArray(AI_MODEL_SUGGESTIONS[p.id])).toBe(true);
      if (p.id !== 'custom') expect(AI_MODEL_SUGGESTIONS[p.id].length).toBeGreaterThan(0);
    }
    expect(AI_MODEL_SUGGESTIONS.deepseek).toContain('deepseek-chat');
    expect(AI_MODEL_SUGGESTIONS.openai).toContain('gpt-4o-mini');
  });

  test('normalizes questions and trims history to recent valid turns', () => {
    expect(normalizeAskQuestion('  什麼是  光合作用？ \n')).toBe('什麼是 光合作用？');
    expect(normalizeAskQuestion('字'.repeat(AI_ASK_QUESTION_MAX + 50)).length).toBe(AI_ASK_QUESTION_MAX);
    expect(normalizeAskQuestion('   ')).toBe('');

    const history = normalizeAskHistory([
      null,
      { role: 'system', content: 'ignore' },
      { role: 'user', content: ' 第一題 ' },
      { role: 'assistant', content: '  第一個回答  ' },
      { role: 'user', content: '   ' },
      { role: 'assistant', content: { bad: true } },
      ...Array.from({ length: AI_ASK_HISTORY_MAX + 3 }, (_, i) => ({
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `turn-${i}`,
      })),
    ]);
    expect(history.length).toBe(AI_ASK_HISTORY_MAX);
    expect(history[history.length - 1]).toEqual({
      role: 'user',
      content: `turn-${AI_ASK_HISTORY_MAX + 2}`,
    });
    expect(normalizeAskHistory(null)).toEqual([]);
  });

  test('formats review context with summary, key points, details and tables', () => {
    const ctx: AIAskContext = {
      mode: 'review',
      subject: '地理',
      chapter: '七上・第 3 章',
      title: '地形',
      summary: '臺灣地形中央高、四周低。',
      keywords: ['中央山脈', '花東縱谷'],
      keyPoints: [{ h: '臺灣五大山脈', t: '中央山脈最長。' }],
      details: [{ h: '東部地形', t: '花東縱谷夾在中央山脈與海岸山脈之間。' }],
      tables: [{ title: '地形比較', headers: ['地形', '特徵'], rows: [['山地', '坡度陡']] }],
    };
    const text = formatAIAskContext(ctx);
    expect(text).toContain('模式：章節複習');
    expect(text).toContain('科目：地理');
    expect(text).toContain('章節位置：七上・第 3 章');
    expect(text).toContain('本章摘要：臺灣地形中央高、四周低。');
    expect(text).toContain('關鍵字：中央山脈、花東縱谷');
    expect(text).toContain('臺灣五大山脈：中央山脈最長。');
    expect(text).toContain('東部地形：花東縱谷夾在中央山脈與海岸山脈之間。');
    expect(text).toContain('地形比較');
    expect(text).toContain('山地｜坡度陡');
  });

  test('quiz context includes question/options and only reveals answer when answered', () => {
    const base: AIAskContext = {
      mode: 'quiz',
      subject: '數學',
      title: '一元一次方程式',
      scopeLabel: '數學・七上・一元一次方程式',
      question: '解 2x + 3 = 11，x 是多少？',
      options: ['2', '3', '4', '5'],
      selectedOption: 'C. 4',
      imageNote: '本題選項含原卷圖片。',
    };
    const unanswered = formatAIAskContext({ ...base, answered: false, correctOption: 'C. 4', explanation: '2x=8 => x=4' });
    expect(unanswered).toContain('模式：測驗中');
    expect(unanswered).toContain('目前題目：\n解 2x + 3 = 11，x 是多少？');
    expect(unanswered).toContain('A. 2');
    expect(unanswered).toContain('使用者目前選擇：C. 4');
    expect(unanswered).toContain('尚未公布答案與解析');
    expect(unanswered).not.toContain('官方解析');
    expect(unanswered).toContain('圖片提示：本題選項含原卷圖片。');

    const answered = formatAIAskContext({
      ...base,
      answered: true,
      correctOption: 'C. 4',
      explanation: '2x=8，x=4。',
    });
    expect(answered).toContain('正確答案：C. 4');
    expect(answered).toContain('官方解析：2x=8，x=4。');
    expect(answered).not.toContain('尚未公布答案與解析');
  });

  test('caps oversized context and builds system + history + user messages', () => {
    const huge = formatAIAskContext({
      mode: 'quiz',
      question: '長'.repeat(5000),
      passage: '文'.repeat(5000),
      options: ['選'.repeat(1000)],
    });
    expect(huge.length).toBeLessThanOrEqual(AI_ASK_CONTEXT_MAX);

    const request = buildAIAskRequest(
      { mode: 'review', subject: '英文', title: '現在完成式', summary: 'have/has + p.p.' },
      [
        { role: 'user', content: '上一題' },
        { role: 'assistant', content: '上一個回答' },
      ],
      '  要怎麼分辨 since 和 for？  ',
    );
    expect(request.system).toContain('CAPReview');
    expect(request.system).toContain('臺灣繁體中文');
    expect(request.system).toContain('不要使用 Markdown');
    expect(request.system).toContain('LaTeX');
    expect(request.system).toContain('科目：英文');
    expect(request.system).toContain('章節標題：現在完成式');
    expect(request.messages).toEqual([
      { role: 'user', content: '上一題' },
      { role: 'assistant', content: '上一個回答' },
      { role: 'user', content: '要怎麼分辨 since 和 for？' },
    ]);

    const emptyQuestion = buildAIAskRequest({ mode: 'review', title: 'x' }, [], '   ');
    expect(emptyQuestion.messages).toEqual([]);
  });
});
