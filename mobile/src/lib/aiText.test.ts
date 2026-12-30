import { describe, expect, test } from 'bun:test';

import { AI_PLAIN_TEXT_INSTRUCTION, toPlainAIText } from './aiText';

describe('plain-text AI output cleanup', () => {
  test('instruction forbids Markdown and LaTeX and recommends plain math notation', () => {
    expect(AI_PLAIN_TEXT_INSTRUCTION).toContain('不要使用 Markdown');
    expect(AI_PLAIN_TEXT_INSTRUCTION).toContain('LaTeX');
    expect(AI_PLAIN_TEXT_INSTRUCTION).toContain('x²');
    expect(AI_PLAIN_TEXT_INSTRUCTION).toContain('√');
  });

  test('converts common LaTeX math into readable plain text', () => {
    expect(toPlainAIText('$$\\frac{1}{2}$$')).toBe('1/2');
    expect(toPlainAIText('$\\frac{x+1}{2}$')).toBe('(x+1)/2');
    expect(toPlainAIText('$x^2 + \\sqrt{4} \\leq 5$')).toBe('x² + √4 ≤ 5');
    expect(toPlainAIText('$\\sqrt{x^2+1}$')).toBe('√(x²+1)');
    expect(toPlainAIText('$\\triangle ABC$ 中，$\\angle A = 60^\\circ$')).toBe('△ ABC 中，∠ A = 60°');
    expect(toPlainAIText('$3 \\times 4 \\div 2 = 6$')).toBe('3 × 4 ÷ 2 = 6');
    expect(toPlainAIText('$\\left( x+1 \\right)$')).toBe('( x+1 )');
    expect(toPlainAIText('$10^{-5}$ 與 $\\pi \\approx 3.14$')).toBe('10⁻⁵ 與 π ≈ 3.14');
    expect(toPlainAIText('\\(a \\neq b\\)')).toBe('a ≠ b');
    expect(toPlainAIText('\\[\\frac{a}{b}\\]')).toBe('a/b');
  });

  test('strips Markdown syntax while keeping content and structure', () => {
    expect(toPlainAIText('**粗體**與*斜體*、`程式碼`')).toBe('粗體與斜體、程式碼');
    expect(toPlainAIText('# 標題\n\n- 第一點\n- 第二點\n1. 第三步')).toBe('標題\n\n• 第一點\n• 第二點\n1. 第三步');
    expect(toPlainAIText('> 引用內容\n\n[連結文字](https://example.com)\n![圖片](a.png)')).toBe('引用內容\n\n連結文字\n圖片');
    expect(toPlainAIText('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(toPlainAIText('~~刪除~~與 ***重要*** 內容')).toBe('刪除與 重要 內容');
    expect(toPlainAIText('| 欄位 | 數值 |\n| --- | --- |\n| x | 2 |')).toBe('欄位 | 數值\nx | 2');
  });

  test('keeps normal plain text unchanged and trims empty input', () => {
    const plain = '2x + 3 = 11，x = 4。\n\n所以答案是 4。';
    expect(toPlainAIText(plain)).toBe(plain);
    expect(toPlainAIText('3 * 4 * 5 = 60')).toBe('3 * 4 * 5 = 60');
    expect(toPlainAIText('   ')).toBe('');
    expect(toPlainAIText(null)).toBe('');
    expect(toPlainAIText(123)).toBe('');
  });
});
