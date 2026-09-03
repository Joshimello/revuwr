import type { QuestionsResponse } from '$lib/pocketbase/pocketbase-types';
import type { ExpandedResponse } from './types';

/**
 * Determines if a conditional question should be shown based on previous answers
 * @param question - The question to check
 * @param allAnswers - All answers in the application
 * @returns boolean - true if question should be shown, false if it should be skipped
 */
export function shouldShowConditionalQuestion(
	question: QuestionsResponse | undefined,
	allAnswers: ExpandedResponse[]
): boolean {
	// If question doesn't exist or is not conditional, always show it
	if (!question || !question.conditional) {
		return true;
	}

	// If no condition questions or answers are defined, don't show
	if (
		!Array.isArray(question.conditionquestion) ||
		question.conditionquestion.length === 0 ||
		typeof question.conditionanswer !== 'object' ||
		question.conditionanswer === null
	) {
		return false;
	}

	const requiredAnswers = question.conditionanswer as Record<string, unknown>;

	// Every configured controller must match. Legacy question settings stored the
	// first radio option as an empty string, so normalize it to option index 0.
	return question.conditionquestion.every((conditionQuestionId) => {
		const conditionAnswer = allAnswers.find(
			(answer) => answer.expand?.question?.id === conditionQuestionId
		);
		const configuredAnswer = requiredAnswers[conditionQuestionId];

		if (!conditionAnswer || typeof configuredAnswer !== 'string') return false;

		const requiredAnswer = configuredAnswer === '' ? '0' : configuredAnswer;
		if (typeof conditionAnswer.response === 'string') {
			return conditionAnswer.response === requiredAnswer;
		}

		if (typeof conditionAnswer.response !== 'object' || conditionAnswer.response === null) {
			return false;
		}

		const responseObj = conditionAnswer.response as Record<string, unknown>;
		if (typeof responseObj.selected === 'number') {
			return responseObj.selected.toString() === requiredAnswer;
		}
		if (Array.isArray(responseObj.selected)) {
			return responseObj.selected.includes(Number.parseInt(requiredAnswer));
		}
		return Object.values(responseObj).includes(requiredAnswer);
	});
}
