import { describe, expect, test } from 'bun:test';

import {
  FIGURE_ALT_MAX,
  FIGURE_CAPTION_MAX,
  FIGURE_MAX_ELEMENTS,
  FIGURE_MAX_POINTS,
  FIGURE_TEXT_MAX,
  FIGURE_WIDTH_MAX,
  FIGURE_WIDTH_MIN,
  normalizeQuestionFigure,
  questionFigureToText,
} from './questionFigure';

const triangle = {
  kind: 'diagram',
  width: 320,
  height: 200,
  alt: '三角形 ABC 與高 AD',
  caption: '圖(一)',
  elements: [
    { type: 'polyline', points: [[60, 160], [240, 160], [150, 40]], closed: true, fill: 'none', stroke: 'ink', strokeWidth: 2 },
    { type: 'line', x1: 150, y1: 40, x2: 150, y2: 160, stroke: 'blue', strokeWidth: 1.5, dash: true },
    { type: 'arrow', x1: 20, y1: 180, x2: 120, y2: 180, stroke: 'red' },
    { type: 'rect', x: 250, y: 40, width: 40, height: 24, fill: 'yellow', stroke: 'ink', strokeWidth: 1 },
    { type: 'circle', cx: 260, cy: 120, r: 18, fill: 'none', stroke: 'accent', strokeWidth: 2 },
    { type: 'text', x: 150, y: 30, text: ' A ', size: 99, anchor: 'middle', color: 'ink', bold: true },
  ],
};

describe('question figure schema', () => {
  test('normalizes supported diagram primitives and color tokens', () => {
    const fig = normalizeQuestionFigure(triangle)!;
    expect(fig).not.toBeNull();
    expect(fig.kind).toBe('diagram');
    expect(fig.width).toBe(320);
    expect(fig.height).toBe(200);
    expect(fig.alt).toBe('三角形 ABC 與高 AD');
    expect(fig.caption).toBe('圖(一)');
    expect(fig.elements).toHaveLength(6);
    expect(fig.elements[0]).toMatchObject({
      type: 'polyline',
      points: [
        { x: 60, y: 160 },
        { x: 240, y: 160 },
        { x: 150, y: 40 },
      ],
      closed: true,
      fill: 'none',
      stroke: 'ink',
      strokeWidth: 2,
    });
    expect(fig.elements[1]).toMatchObject({ type: 'line', stroke: 'blue', strokeWidth: 1.5, dash: true });
    expect(fig.elements[2]).toMatchObject({ type: 'arrow', stroke: 'red' });
    expect(fig.elements[3]).toMatchObject({ type: 'rect', width: 40, height: 24, strokeWidth: 1 });
    expect(fig.elements[4]).toMatchObject({ type: 'circle', r: 18, stroke: 'accent' });
    expect(fig.elements[5]).toMatchObject({ type: 'text', text: 'A', size: 28, anchor: 'middle', bold: true });
  });

  test('drops malformed elements, unknown colors and keeps valid ones', () => {
    const fig = normalizeQuestionFigure({
      width: 9999,
      height: -10,
      alt: '  alt   text  ',
      elements: [
        null,
        { type: 'line', x1: 0, y1: 'bad', x2: 1, y2: 1 },
        { type: 'line', x1: 0, y1: 0, x2: 10, y2: 10, stroke: 'url(javascript:alert(1))', strokeWidth: 999 },
        { type: 'polyline', points: [[0, 0]], fill: 'ink' },
        { type: 'polyline', points: [[0, 0], [10, 10], ['x', 3]], stroke: 'green', strokeWidth: 0.01 },
        { type: 'rect', x: 0, y: 0, width: -5, height: 10 },
        { type: 'circle', cx: 10, cy: 10, r: 0 },
        { type: 'text', x: 1, y: 2, text: '   ' },
        { type: 'script', x: 1, y: 2 },
        { type: 'text', x: 1, y: 2, text: '字'.repeat(FIGURE_TEXT_MAX + 20), size: 2, color: 'red' },
      ],
    })!;
    expect(fig.width).toBe(FIGURE_WIDTH_MAX);
    expect(fig.width).toBeGreaterThanOrEqual(FIGURE_WIDTH_MIN);
    expect(fig.height).toBe(100); // clamped to FIGURE_HEIGHT_MIN
    expect(fig.alt).toBe('alt text');
    expect(fig.elements).toHaveLength(3);
    expect(fig.elements[0]).toMatchObject({ type: 'line', strokeWidth: 6 }); // invalid color falls back to default at render
    expect(fig.elements[0]).not.toHaveProperty('stroke');
    expect(fig.elements[1]).toMatchObject({ type: 'polyline', points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], stroke: 'green', strokeWidth: 0.5 });
    expect(fig.elements[2]).toMatchObject({ type: 'text', size: 6, color: 'red' });
    if (fig.elements[2].type === 'text') expect(fig.elements[2].text.length).toBe(FIGURE_TEXT_MAX);
    expect(normalizeQuestionFigure(null)).toBeNull();
    expect(normalizeQuestionFigure({ elements: [] })).toBeNull();
    expect(normalizeQuestionFigure({ elements: [{ type: 'unknown' }] })).toBeNull();
  });

  test('polyline points normalize to Firestore-safe objects and accept legacy tuples', () => {
    const hasNestedArray = (value: unknown): boolean => {
      if (Array.isArray(value)) {
        return value.some((item) => Array.isArray(item) || hasNestedArray(item));
      }
      if (value && typeof value === 'object') {
        return Object.values(value as Record<string, unknown>).some(hasNestedArray);
      }
      return false;
    };
    const mixed = normalizeQuestionFigure({
      elements: [
        {
          type: 'polyline',
          points: [{ x: 1, y: 2 }, { x: '3', y: 4 }, { x: 5 }, null, [6, 7], [8, 9]],
        },
      ],
    })!;
    expect(mixed.elements[0]).toMatchObject({
      type: 'polyline',
      points: [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
        { x: 6, y: 7 },
        { x: 8, y: 9 },
      ],
    });
    const legacy = normalizeQuestionFigure({
      elements: [{ type: 'polyline', points: [[10, 20], [30, 40]] }],
    })!;
    expect(legacy.elements[0]).toMatchObject({
      points: [{ x: 10, y: 20 }, { x: 30, y: 40 }],
    });
    expect(hasNestedArray(mixed)).toBe(false);
    expect(hasNestedArray(legacy)).toBe(false);
  });

  test('caps element count, points and metadata lengths', () => {
    const many: unknown[] = Array.from({ length: FIGURE_MAX_ELEMENTS + 20 }, (_, i) => ({
      type: 'line',
      x1: i % 50,
      y1: 0,
      x2: i % 50,
      y2: 10,
    }));
    many.push({ type: 'polyline', points: Array.from({ length: FIGURE_MAX_POINTS + 30 }, (_, i) => [i % 100, i % 50]) });
    const fig = normalizeQuestionFigure({
      alt: 'a'.repeat(FIGURE_ALT_MAX + 20),
      caption: 'c'.repeat(FIGURE_CAPTION_MAX + 20),
      elements: many,
    })!;
    expect(fig.elements).toHaveLength(FIGURE_MAX_ELEMENTS);
    expect(fig.alt).toHaveLength(FIGURE_ALT_MAX);
    expect(fig.caption).toHaveLength(FIGURE_CAPTION_MAX);

    const longPoly = normalizeQuestionFigure({
      elements: [{ type: 'polyline', points: Array.from({ length: FIGURE_MAX_POINTS + 30 }, (_, i) => [i, i]) }],
    })!;
    expect(longPoly.elements[0].type).toBe('polyline');
    if (longPoly.elements[0].type === 'polyline') {
      expect(longPoly.elements[0].points).toHaveLength(FIGURE_MAX_POINTS);
    }
  });

  test('exports readable figure text for search and Ask-AI context', () => {
    const fig = normalizeQuestionFigure(triangle)!;
    const text = questionFigureToText(fig);
    expect(text).toContain('三角形 ABC 與高 AD');
    expect(text).toContain('圖(一)');
    expect(text).toContain('A');
    expect(questionFigureToText(null)).toBe('');
  });
});
