import { getRecord, listRecords, saveRecord, transaction } from '@repo/db';
import type { EventsResponse, UsersResponse } from '@repo/db/types';
import { m } from '$lib/paraglide/messages';

type EventWithQuestions = EventsResponse<unknown, { questions: { id: string; type: string }[] }>;

export function eventIsOpen(
	event: Pick<
		EventsResponse,
		'status' | 'startDate' | 'endDate' | 'beforeStartDate' | 'afterStartDate'
	>
) {
	const now = Date.now();
	const notStarted = new Date(event.startDate).getTime() > now;
	const isEnded = new Date(event.endDate).getTime() + 86400000 < now;
	return (
		event.status === 'active' &&
		!(notStarted && event.beforeStartDate !== 'allow') &&
		!(isEnded && event.afterStartDate !== 'allow')
	);
}

/** Starts a draft with one empty answer per question, or explains why it cannot. */
export function createApplication(
	eventId: string,
	user: UsersResponse
): { id: string } | { message: string } {
	return transaction(() => {
		if (user.guestEvent && user.guestEvent !== eventId) {
			return { message: m.guest_wrong_event() };
		}
		const event = getRecord<EventWithQuestions>('events', eventId, { include: 'questions' });
		if (!event.expand.questions.length) return { message: m.error_questions_not_fetched() };
		if (!eventIsOpen(event)) return { message: m.error_event_not_open() };

		const applications = listRecords('applications', {
			where: { responder: user.id, event: event.id, excludeStatus: 'trashed' }
		});
		if (applications.length >= event.responseLimit) {
			return { message: m.error_application_limit_reached() };
		}

		const application = saveRecord('applications', {
			event: event.id,
			responder: user.id,
			status: 'draft'
		});
		for (const question of event.expand.questions) {
			saveRecord('answers', {
				application: application.id,
				question: question.id,
				valid: question.type === 'info'
			});
		}
		return { id: application.id };
	});
}
