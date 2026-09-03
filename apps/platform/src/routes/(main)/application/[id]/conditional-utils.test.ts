import { describe, expect, it } from 'vitest';
import type { QuestionsResponse } from '$lib/pocketbase/pocketbase-types';
import { shouldShowConditionalQuestion } from './conditional-utils';
import type { ExpandedResponse } from './types';

function controllerAnswer(id: string, selected: number): ExpandedResponse {
	return {
		id: `${id}-answer`,
		question: id,
		response: { selected },
		expand: { question: { id } as QuestionsResponse }
	} as ExpandedResponse;
}

function conditionalQuestion(expected: Record<string, string>): QuestionsResponse {
	return {
		id: 'conditional',
		conditional: true,
		conditionquestion: Object.keys(expected),
		conditionanswer: expected
	} as QuestionsResponse;
}

describe('shouldShowConditionalQuestion', () => {
	it('requires all configured controller answers to match', () => {
		const answers = [controllerAnswer('group', 1), controllerAnswer('cross-college', 0)];

		expect(
			shouldShowConditionalQuestion(
				conditionalQuestion({ group: '1', 'cross-college': '0' }),
				answers
			)
		).toBe(true);
		expect(
			shouldShowConditionalQuestion(
				conditionalQuestion({ group: '1', 'cross-college': '1' }),
				answers
			)
		).toBe(false);
	});

	it('interprets legacy blank condition values as the first radio option', () => {
		expect(
			shouldShowConditionalQuestion(conditionalQuestion({ 'cross-college': '' }), [
				controllerAnswer('cross-college', 0)
			])
		).toBe(true);
	});

	it('does not show a conditional question with incomplete configuration', () => {
		expect(
			shouldShowConditionalQuestion(
				{
					conditional: true,
					conditionquestion: [],
					conditionanswer: {}
				} as unknown as QuestionsResponse,
				[]
			)
		).toBe(false);
	});
});
