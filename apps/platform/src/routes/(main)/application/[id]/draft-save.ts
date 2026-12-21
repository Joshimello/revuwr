/** Question types whose answers are lists of rows and may be saved while incomplete. */
const draftSaveTypes = new Set(['member', 'activity']);

/** Question types rendered as wide tables. */
const tableQuestionTypes = new Set(['member', 'activity', 'budget']);

export function isDraftSaveType(type: unknown): boolean {
	return typeof type === 'string' && draftSaveTypes.has(type);
}

export function isTableQuestionType(type: unknown): boolean {
	return typeof type === 'string' && tableQuestionTypes.has(type);
}

/** A draft must at least be a list of row objects, even if rows are incomplete. */
export function isDraftRowList(response: unknown): response is Record<string, unknown>[] {
	return (
		Array.isArray(response) &&
		response.every((row) => typeof row === 'object' && row !== null && !Array.isArray(row))
	);
}
