import { parseDate } from '@internationalized/date';

export function parseBirthday(value: unknown) {
	if (typeof value !== 'string') return undefined;
	const date = value.trim().split(/[T ]/, 1)[0];
	try {
		const parsed = parseDate(date);
		return parsed.toString() === date ? parsed : undefined;
	} catch {
		return undefined;
	}
}
