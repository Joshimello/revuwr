import { describe, expect, it } from 'vitest';
import { evaluateBudgetFormula } from '@repo/form-schema';

describe('budget formulas', () => {
	it('handles references, arithmetic precedence, grouping, and powers', () => {
		const items = [{ defaultPrice: '2.5', defaultQuantity: 4 }];
		expect(evaluateBudgetFormula('({1T} + {1P}) / {1Q} + 2**3**2', items)).toBe(515.125);
	});

	it('rejects executable expressions, unsafe input values, and non-finite results', () => {
		expect(evaluateBudgetFormula('(console.log("marker"), 6)', [])).toBeNull();
		expect(evaluateBudgetFormula('{1P}', [{ defaultPrice: '1; throw 42' }])).toBeNull();
		expect(evaluateBudgetFormula('1/0', [])).toBeNull();
		expect(evaluateBudgetFormula('1'.repeat(513), [])).toBeNull();
	});
});
