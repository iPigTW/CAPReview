/**
 * Plain-text helpers for AI outputs: prompt rule + defensive cleanup for
 * Markdown / LaTeX that models sometimes emit despite instructions.
 * Pure TypeScript (no React Native imports) so `bun test` can cover it.
 */

export const AI_PLAIN_TEXT_INSTRUCTION =
  '一律使用純文字回答，不要使用 Markdown（例如 # 標題、**粗體**、*斜體*、`程式碼`、``` 程式碼區塊、表格、> 引用或 [文字](網址) 連結）' +
  '，也不要使用 LaTeX（例如 $...$、\\(...\\)、\\[...\\]、\\frac、\\sqrt、\\times、\\angle 等命令）。' +
  '數學式請用一般文字與常見 Unicode 符號表示（例如 x²、√、÷、≤、≥、≠、∠、△、π、°）；' +
  '需要分段時使用空行，需要列點時使用「• 」或「1. 2. 3.」純文字編號。';

const SYMBOLS: Record<string, string> = {
  times: '×',
  div: '÷',
  pm: '±',
  mp: '∓',
  cdot: '·',
  le: '≤',
  leq: '≤',
  ge: '≥',
  geq: '≥',
  ne: '≠',
  neq: '≠',
  approx: '≈',
  equiv: '≡',
  angle: '∠',
  triangle: '△',
  parallel: '∥',
  perp: '⊥',
  circ: '°',
  degree: '°',
  pi: 'π',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  sigma: 'σ',
  omega: 'ω',
  Delta: 'Δ',
  Omega: 'Ω',
  rightarrow: '→',
  to: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  infty: '∞',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  supset: '⊃',
  cup: '∪',
  cap: '∩',
  because: '∵',
  therefore: '∴',
  sum: 'Σ',
  int: '∫',
  ldots: '…',
  dots: '…',
  '%': '%',
  '{': '{',
  '}': '}',
  _: '_',
};

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
};

function toSuperscript(value: string): string {
  let out = '';
  for (const ch of value) {
    const mapped = SUPERSCRIPTS[ch];
    if (!mapped) return `^${value}`;
    out += mapped;
  }
  return out;
}

function wrapIfComplex(value: string): string {
  const v = value.trim();
  return /^[A-Za-z0-9.]+$/.test(v) ? v : `(${v})`;
}

function convertLatex(input: string): string {
  let s = input;
  // Display / inline math delimiters.
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, '$1');
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, '$1');
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, '$1');
  s = s.replace(/\$([^$\n]+?)\$/g, '$1');

  // Structural commands.
  s = s.replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, '');
  s = s.replace(/\\(?:,|;|:|!|quad|qquad)/g, ' ');
  s = s.replace(/\\\\/g, '\n');
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|textbf|boldsymbol)\{([^{}]*)\}/g, '$1');

  // Fractions and roots (a couple of passes for simple nesting).
  for (let i = 0; i < 3; i += 1) {
    const next = s.replace(/\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, a: string, b: string) => {
      return `${wrapIfComplex(a)}/${wrapIfComplex(b)}`;
    });
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, (_m, n: string, x: string) => `${toSuperscript(n)}√${wrapIfComplex(x)}`);
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_m, x: string) => `√${wrapIfComplex(x)}`);
  s = s.replace(/\\sqrt\s+([A-Za-z0-9]+)/g, (_m, x: string) => `√${x}`);

  // Degrees written as ^\circ or ^{\circ}.
  s = s.replace(/\^\{?\\circ\}?/g, '°');

  // Symbols / commands.
  s = s.replace(/\\([A-Za-z]+|[%{}_])/g, (m, name: string) => {
    if (Object.prototype.hasOwnProperty.call(SYMBOLS, name)) return SYMBOLS[name];
    return m === '\\ ' ? ' ' : '';
  });

  // Braces left over from grouping and superscripts.
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, v: string) => toSuperscript(v));
  s = s.replace(/\^([+-]?[0-9]+)/g, (_m, v: string) => toSuperscript(v));
  s = s.replace(/\^\{([^{}]+)\}/g, '^$1');
  s = s.replace(/\\/g, '');
  s = s.replace(/[{}]/g, (ch, idx, str) => {
    // Keep real Chinese/English prose braces only when surrounded by non-math
    // context; LaTeX grouping braces are usually adjacent to operators.
    const prev = idx > 0 ? str[idx - 1] : '';
    const next = idx < str.length - 1 ? str[idx + 1] : '';
    if (/[A-Za-z0-9_^=+\-*/\\]/.test(prev) && /[A-Za-z0-9_^=+\-*/\\]/.test(next)) return '';
    return ch;
  });
  return s;
}

function convertMarkdown(input: string): string {
  let s = input;
  // Fenced code blocks: drop fences but keep content.
  s = s.replace(/^[ \t]*```[^\n]*$/gm, '');
  s = s.replace(/^[ \t]*~~~[^\n]*$/gm, '');
  // Images / links.
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  // Headings, blockquotes, horizontal rules.
  s = s.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  s = s.replace(/^[ \t]{0,3}>[ \t]?/gm, '');
  s = s.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '');
  // Bullet lists -> plain bullet character.
  s = s.replace(/^([ \t]*)[-*+][ \t]+/gm, '$1• ');
  // Inline code, bold, italic, strikethrough.
  s = s.replace(/`([^`\n]+)`/g, '$1');
  s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, '$1');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  s = s.replace(/__([^_\n]+)__/g, '$1');
  s = s.replace(/~~([^~\n]+)~~/g, '$1');
  s = s.replace(/^\*([^*\n]+)\*$/gm, '$1');
  s = s.replace(/\*([^*\s][^*\n]*[^*\s])\*/g, '$1');
  s = s.replace(/(^|[\s（(])\*([^*\s])\*(?=$|[\s）)。，,.;:：!?！？])/g, '$1$2');
  s = s.replace(/(^|[\s（(])_([^_\n]+)_(?=$|[\s）)。，,.;:：!?！？])/g, '$1$2');
  // Markdown tables -> plain pipe-separated rows without divider lines or outer pipes.
  s = s
    .split('\n')
    .filter((line) => {
      if (!line.includes('|')) return true;
      const cells = line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.length < 2) return true;
      return !cells.every((c) => /^:?-{2,}:?$/.test(c));
    })
    .map((line) => {
      if (/^[ \t]*\|.*\|[ \t]*$/.test(line)) {
        return line
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim())
          .join(' | ');
      }
      return line;
    })
    .join('\n');
  return s;
}

/**
 * Convert Markdown / LaTeX-ish model output into clean plain text.
 * Keeps ordinary punctuation, formulas written in ASCII/Unicode, and newlines.
 */
export function toPlainAIText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const text = raw.replace(/\r\n?/g, '\n');
  if (!text.trim()) return '';
  let s = convertMarkdown(convertLatex(text));
  // Convert Markdown-ish inline emphasis left over after LaTeX conversion.
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  s = s.replace(/\n{3,}/g, '\n\n');
  s = s.replace(/[ \t]+$/gm, '');
  return s.trim();
}
