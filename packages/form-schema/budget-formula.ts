type BudgetValue = { defaultPrice?: unknown; defaultQuantity?: unknown };

function budgetNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return 0;
  return typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
}

/** Evaluate budget arithmetic without treating stored text as JavaScript. */
export function evaluateBudgetFormula(
  formula: unknown,
  values: readonly BudgetValue[]
): number | null {
  if (typeof formula !== 'string' || !formula.trim() || formula.length > 512) return null;

  const source = formula;
  const token = /\s*(\{\d+[PQT]\}|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|\*\*|[()+*/%\-])/y;
  let offset = 0;
  let current = '';

  function advance() {
    token.lastIndex = offset;
    const match = token.exec(source);
    if (match) {
      offset = token.lastIndex;
      current = match[1];
    } else {
      current = source.slice(offset).trim() ? '?' : '';
    }
  }

  function atom(): number {
    if (current === '+' || current === '-') {
      const sign = current === '-' ? -1 : 1;
      advance();
      return sign * expression(3);
    }
    if (current === '(') {
      advance();
      const value = expression(1);
      if (String(current) !== ')') throw new Error('Unclosed group');
      advance();
      return value;
    }
    if (/^[\d.]/.test(current)) {
      const value = Number(current);
      advance();
      return value;
    }
    const reference = /^\{(\d+)([PQT])\}$/.exec(current);
    if (!reference) throw new Error('Expected a number');
    advance();
    const item = values[Number(reference[1]) - 1];
    const price = budgetNumber(item?.defaultPrice);
    const quantity = budgetNumber(item?.defaultQuantity);
    return reference[2] === 'P' ? price : reference[2] === 'Q' ? quantity : price * quantity;
  }

  const precedence: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '**': 3 };
  function expression(minimum: number): number {
    let left = atom();
    while (precedence[current] >= minimum) {
      const op = current;
      advance();
      const right = expression(precedence[op] + (op === '**' ? 0 : 1));
      switch (op) {
        case '+':
          left += right;
          break;
        case '-':
          left -= right;
          break;
        case '*':
          left *= right;
          break;
        case '/':
          left /= right;
          break;
        case '%':
          left %= right;
          break;
        case '**':
          left **= right;
          break;
      }
      if (!Number.isFinite(left)) throw new Error('Non-finite result');
    }
    return left;
  }

  try {
    advance();
    const value = expression(1);
    return !current && Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
