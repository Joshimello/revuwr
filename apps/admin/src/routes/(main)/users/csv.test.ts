import { expect, test } from 'vitest';
import { csvCell } from './csv';

test('exports formula-like profile strings as spreadsheet text', () => {
	expect(csvCell('  =1+1')).toBe('"\'  =1+1"');
	expect(csvCell('+886912345678')).toBe('"\'+886912345678"');
	expect(csvCell('＝1+1')).toBe('"\'＝1+1"');
	expect(csvCell('Humanities, "East"')).toBe('"Humanities, ""East"""');
	expect(csvCell(0)).toBe('"0"');
});
