import { getRecord, saveRecord, transaction } from '@repo/db';
import type { EventsResponse, QuestionsResponse } from '@repo/db/types';

type EventForm = EventsResponse<
	unknown,
	{ questions: QuestionsResponse<Record<string, unknown>>[] }
>;

export function copyEvent(sourceId: string, name: string) {
	return transaction(() => {
		const source = getRecord<EventForm>('events', sourceId, { include: 'questions' });
		const questions = source.expand?.questions ?? [];
		const questionIds = new Map(
			questions.map(({ id, type, title, description, required, options, page, conditional }) => [
				id,
				saveRecord('questions', { type, title, description, required, options, page, conditional }).id
			])
		);

		for (const question of questions) {
			const controllers = question.conditionquestion ?? [];
			// A conditional question with a missing controller stays hidden in the copy.
			if (!controllers.length || controllers.some((id) => !questionIds.has(id))) continue;

			saveRecord(
				'questions',
				{
					conditionquestion: controllers.map((id) => questionIds.get(id)!),
					conditionanswer: Object.fromEntries(
						controllers.map((id) => [questionIds.get(id)!, question.conditionanswer?.[id]])
					)
				},
				questionIds.get(question.id)!
			);
		}

		return saveRecord('events', {
			name,
			status: 'archived',
			description: source.description,
			moreInfo: source.moreInfo,
			startDate: source.startDate,
			endDate: source.endDate,
			beforeStartDate: source.beforeStartDate,
			afterStartDate: source.afterStartDate,
			responseLimit: source.responseLimit,
			responsePrefix: source.responsePrefix,
			canWithdraw: source.canWithdraw,
			allowGuests: source.allowGuests,
			guestTitle: source.guestTitle,
			guestDescription: source.guestDescription,
			terms: source.terms,
			questions: [...questionIds.values()],
			reprQuestion: questionIds.get(source.reprQuestion ?? '') ?? null
		});
	});
}
