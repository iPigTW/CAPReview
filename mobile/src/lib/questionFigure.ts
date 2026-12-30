/**
 * Pure schema + validator for AI-generated question diagrams.
 *
 * AI models return a small JSON drawing language (lines, arrows, polylines,
 * rects, circles and text) that `QuestionFigure.tsx` renders with
 * react-native-svg. Keeping the schema structured avoids raw SVG / HTML
 * injection and keeps diagrams crisp offline on Android, iOS and Web.
 */

export const FIGURE_COLOR_TOKENS = [
  'ink',
  'muted',
  'grid',
  'brand',
  'accent',
  'blue',
  'green',
  'red',
  'orange',
  'yellow',
  'paper',
  'none',
] as const;

export type FigureColor = (typeof FIGURE_COLOR_TOKENS)[number];
/**
 * Polyline vertices are stored as `{ x, y }` objects (not tuples) because
 * Firestore rejects nested arrays such as `[[x, y], ...]`. The normalizer
 * still accepts legacy tuple points so old local data and AI replies using
 * `[x, y]` keep working and are converted to objects before saving/syncing.
 */
export type FigurePoint = { x: number; y: number };
export type FigureAnchor = 'start' | 'middle' | 'end';

export type QuestionFigureElement =
  | {
      type: 'line' | 'arrow';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke?: FigureColor;
      strokeWidth?: number;
      dash?: boolean;
    }
  | {
      type: 'polyline';
      points: FigurePoint[];
      closed?: boolean;
      fill?: FigureColor;
      stroke?: FigureColor;
      strokeWidth?: number;
      dash?: boolean;
    }
  | {
      type: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      fill?: FigureColor;
      stroke?: FigureColor;
      strokeWidth?: number;
      dash?: boolean;
    }
  | {
      type: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill?: FigureColor;
      stroke?: FigureColor;
      strokeWidth?: number;
      dash?: boolean;
    }
  | {
      type: 'text';
      x: number;
      y: number;
      text: string;
      size?: number;
      anchor?: FigureAnchor;
      color?: FigureColor;
      bold?: boolean;
    };

export type QuestionFigure = {
  kind: 'diagram';
  width: number;
  height: number;
  alt?: string;
  caption?: string;
  elements: QuestionFigureElement[];
};

export const FIGURE_WIDTH_MIN = 160;
export const FIGURE_WIDTH_MAX = 420;
export const FIGURE_HEIGHT_MIN = 100;
export const FIGURE_HEIGHT_MAX = 360;
export const FIGURE_MAX_ELEMENTS = 80;
export const FIGURE_MAX_POINTS = 80;
export const FIGURE_TEXT_MAX = 60;
export const FIGURE_ALT_MAX = 160;
export const FIGURE_CAPTION_MAX = 80;

const COLOR_SET = new Set<string>(FIGURE_COLOR_TOKENS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value: unknown): string {
  return typeof value === 'string'
    ? value
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    : '';
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function num(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(clamp(n, -1000, 2000) * 100) / 100;
}

function positiveNum(value: unknown): number | null {
  const n = num(value);
  return n !== null && n > 0 ? n : null;
}

function color(value: unknown): FigureColor | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toLowerCase();
  return COLOR_SET.has(v) ? (v as FigureColor) : undefined;
}

function strokeWidth(value: unknown): number | undefined {
  const n = num(value);
  if (n === null) return undefined;
  return Math.round(clamp(n, 0.5, 6) * 100) / 100;
}

function optionalDash(value: unknown): boolean | undefined {
  return value === true ? true : undefined;
}

function normalizeElement(raw: unknown): QuestionFigureElement | null {
  if (!isRecord(raw)) return null;
  const type = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
  switch (type) {
    case 'line':
    case 'arrow': {
      const x1 = num(raw.x1);
      const y1 = num(raw.y1);
      const x2 = num(raw.x2);
      const y2 = num(raw.y2);
      if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
      const stroke = color(raw.stroke);
      const sw = strokeWidth(raw.strokeWidth ?? raw.width);
      const dash = optionalDash(raw.dash);
      return {
        type,
        x1,
        y1,
        x2,
        y2,
        ...(stroke ? { stroke } : {}),
        ...(sw ? { strokeWidth: sw } : {}),
        ...(dash ? { dash } : {}),
      };
    }
    case 'polyline': {
      if (!Array.isArray(raw.points)) return null;
      const points: FigurePoint[] = [];
      for (const point of raw.points.slice(0, FIGURE_MAX_POINTS)) {
        let x: number | null = null;
        let y: number | null = null;
        if (Array.isArray(point)) {
          // Legacy / AI tuple format: [x, y]
          if (point.length < 2) continue;
          x = num(point[0]);
          y = num(point[1]);
        } else if (isRecord(point)) {
          x = num(point.x);
          y = num(point.y);
        } else {
          continue;
        }
        if (x === null || y === null) continue;
        points.push({ x, y });
      }
      if (points.length < 2) return null;
      const fill = color(raw.fill);
      const stroke = color(raw.stroke);
      const sw = strokeWidth(raw.strokeWidth ?? raw.width);
      const dash = optionalDash(raw.dash);
      return {
        type: 'polyline',
        points,
        ...(raw.closed === true ? { closed: true } : {}),
        ...(fill ? { fill } : {}),
        ...(stroke ? { stroke } : {}),
        ...(sw ? { strokeWidth: sw } : {}),
        ...(dash ? { dash } : {}),
      };
    }
    case 'rect': {
      const x = num(raw.x ?? 0);
      const y = num(raw.y ?? 0);
      const width = positiveNum(raw.width);
      const height = positiveNum(raw.height);
      if (x === null || y === null || width === null || height === null) return null;
      const rxRaw = num(raw.rx);
      const rx = rxRaw !== null ? Math.round(clamp(rxRaw, 0, 40) * 100) / 100 : undefined;
      const fill = color(raw.fill);
      const stroke = color(raw.stroke);
      const sw = strokeWidth(raw.strokeWidth ?? raw.borderWidth);
      const dash = optionalDash(raw.dash);
      return {
        type: 'rect',
        x,
        y,
        width,
        height,
        ...(rx ? { rx } : {}),
        ...(fill ? { fill } : {}),
        ...(stroke ? { stroke } : {}),
        ...(sw ? { strokeWidth: sw } : {}),
        ...(dash ? { dash } : {}),
      };
    }
    case 'circle': {
      const cx = num(raw.cx);
      const cy = num(raw.cy);
      const r = positiveNum(raw.r);
      if (cx === null || cy === null || r === null) return null;
      const fill = color(raw.fill);
      const stroke = color(raw.stroke);
      const sw = strokeWidth(raw.strokeWidth ?? raw.width);
      const dash = optionalDash(raw.dash);
      return {
        type: 'circle',
        cx,
        cy,
        r: Math.round(clamp(r, 0.5, 500) * 100) / 100,
        ...(fill ? { fill } : {}),
        ...(stroke ? { stroke } : {}),
        ...(sw ? { strokeWidth: sw } : {}),
        ...(dash ? { dash } : {}),
      };
    }
    case 'text': {
      const x = num(raw.x);
      const y = num(raw.y);
      const text = cleanText(raw.text).slice(0, FIGURE_TEXT_MAX);
      if (x === null || y === null || !text) return null;
      const sizeRaw = num(raw.size);
      const size = sizeRaw !== null ? Math.round(clamp(sizeRaw, 6, 28) * 100) / 100 : undefined;
      const anchor =
        raw.anchor === 'middle' || raw.anchor === 'end' || raw.anchor === 'start'
          ? raw.anchor
          : undefined;
      const textColor = color(raw.color ?? raw.fill);
      return {
        type: 'text',
        x,
        y,
        text,
        ...(size ? { size } : {}),
        ...(anchor ? { anchor } : {}),
        ...(textColor ? { color: textColor } : {}),
        ...(raw.bold === true ? { bold: true } : {}),
      };
    }
    default:
      return null;
  }
}

/** Validate and sanitize an AI-returned figure. Returns null when unusable. */
export function normalizeQuestionFigure(raw: unknown): QuestionFigure | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.elements)) return null;
  const widthN = num(raw.width);
  const heightN = num(raw.height);
  const width = widthN !== null ? Math.round(clamp(widthN, FIGURE_WIDTH_MIN, FIGURE_WIDTH_MAX)) : 320;
  const height = heightN !== null ? Math.round(clamp(heightN, FIGURE_HEIGHT_MIN, FIGURE_HEIGHT_MAX)) : 200;
  const elements: QuestionFigureElement[] = [];
  for (const item of raw.elements) {
    if (elements.length >= FIGURE_MAX_ELEMENTS) break;
    const el = normalizeElement(item);
    if (el) elements.push(el);
  }
  if (!elements.length) return null;
  const alt = cleanText(raw.alt).slice(0, FIGURE_ALT_MAX);
  const caption = cleanText(raw.caption).slice(0, FIGURE_CAPTION_MAX);
  return {
    kind: 'diagram',
    width,
    height,
    ...(alt ? { alt } : {}),
    ...(caption ? { caption } : {}),
    elements,
  };
}

/** Compact text description useful for search / Ask-AI context. */
export function questionFigureToText(figure: QuestionFigure | null | undefined): string {
  if (!figure) return '';
  const parts: string[] = [];
  if (figure.alt) parts.push(figure.alt);
  if (figure.caption) parts.push(figure.caption);
  for (const el of figure.elements) {
    if (el.type === 'text' && el.text) parts.push(el.text);
  }
  return Array.from(new Set(parts)).join('・');
}
