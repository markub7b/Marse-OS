export interface MathPreviewResult {
  expression: string;
  value: number;
  formatted: string;
}

const MAX_EXPR_LENGTH = 80;
const MAX_TOKENS = 64;

/**
 * Safe recursive-descent arithmetic evaluator (zero eval / zero Function).
 * Supports +, -, *, /, ×, ÷, %, ^, parentheses, unary +/-, and comma decimals.
 */
export function evaluateSpotlightMath(rawQuery: string): MathPreviewResult | null {
  const trimmed = rawQuery.trim();
  if (!trimmed || trimmed.length > MAX_EXPR_LENGTH) return null;

  // Normalize display operators & European decimal commas
  const normalized = trimmed
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');

  // Must look like a math expression containing at least one operator and only safe chars
  if (!/^[0-9+\-*/%^().]+$/.test(normalized)) return null;
  if (!/[+\-*/%^]/.test(normalized)) return null;
  // Avoid treating plain negative single numbers like "-5" as a calculation
  if (/^-\d+(\.\d+)?$/.test(normalized)) return null;

  const tokens = tokenize(normalized);
  if (!tokens || tokens.length < 3 || tokens.length > MAX_TOKENS) return null;

  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parsePower();
    if (left === null) return null;
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (right === null) return null;
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        if (right === 0) return null;
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number | null {
    const base = parseUnary();
    if (base === null) return null;
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      if (exp === null || Math.abs(exp) > 100) return null;
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number | null {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      const val = parseUnary();
      return val === null ? null : -val;
    }
    return parsePrimary();
  }

  function parsePrimary(): number | null {
    const tok = peek();
    if (!tok) return null;
    if (tok === '(') {
      consume();
      const val = parseExpression();
      if (val === null || consume() !== ')') return null;
      return val;
    }
    if (/^\d+(\.\d+)?$/.test(tok) || /^\.\d+$/.test(tok)) {
      consume();
      const num = Number(tok);
      return Number.isFinite(num) ? num : null;
    }
    return null;
  }

  const value = parseExpression();
  if (value === null || pos !== tokens.length || !Number.isFinite(value)) return null;

  const rounded = Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(12));
  const formatted = new Intl.NumberFormat('sk-SK', {
    maximumFractionDigits: 6,
  }).format(rounded);

  return {
    expression: trimmed,
    value: rounded,
    formatted,
  };
}

function tokenize(input: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if ('+-*/%^()'.includes(ch)) {
      out.push(ch);
      i += 1;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let end = i;
      let dots = 0;
      while (end < input.length && ((input[end] >= '0' && input[end] <= '9') || input[end] === '.')) {
        if (input[end] === '.') dots += 1;
        if (dots > 1) return null;
        end += 1;
      }
      out.push(input.slice(i, end));
      i = end;
      continue;
    }
    return null;
  }
  return out;
}

export function buildWebSearchUrl(query: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;
}
