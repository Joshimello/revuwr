import { base } from '$app/paths';
import { getRecord, listRecords, saveRecord, transaction } from '@repo/db';
import { error, fail, isRedirect, redirect } from '@sveltejs/kit';
import { m } from '$lib/paraglide/messages';
import type { Event } from './types';
import {
	Collections,
	type ApplicationsResponse,
	type AnswersResponse,
	type EventsResponse
} from '@repo/db/types';

type ExpandedApplicationsForCreate = ApplicationsResponse<{
	response: AnswersResponse[];
	event: EventsResponse;
}> & {
	reprAnswer?: string;
};

export const load = async ({ locals, params }) => {
	try {
		const event = getRecord<Event>(Collections.Events, params.id);

		let applications: ExpandedApplicationsForCreate[] = [];
		if (locals.user) {
			const rawApplications = listRecords<ExpandedApplicationsForCreate>(Collections.Applications, {
				where: { responder: locals.user.id, event: event.id, excludeStatus: 'trashed' },
				include: 'response,event'
			});

			// Process each application to find the representative answer
			applications = rawApplications.map((app) => {
				let reprAnswer = '';

				if (app.expand?.event?.reprQuestion && app.expand?.response) {
					// Find the answer that matches the representative question ID
					const matchingAnswer = app.expand.response.find(
						(answer) => answer.question === app.expand.event.reprQuestion
					);

					if (matchingAnswer) {
						reprAnswer = (matchingAnswer.response as string) || '';
					}
				}

				return {
					...app,
					reprAnswer
				};
			});
		}

		return {
			event: event,
			applications: applications
		};
	} catch (err) {
		if (err instanceof Error) {
			return error(500, err.message);
		} else {
			return error(500, m.error_generic());
		}
	}
};

export const actions = {
	async default({ params, locals }) {
		const user = locals.user;
		if (!user) return fail(401, { message: m.error_user_not_logged_in() });

		try {
			const result = transaction(() => {
				const event = getRecord<Event>('events', params.id, { include: 'questions' });
				if (!event.expand.questions.length)
					return fail(400, { message: m.error_questions_not_fetched() });
				const now = Date.now();
				const notStarted = new Date(event.startDate).getTime() > now;
				const isEnded = new Date(event.endDate).getTime() + 86400000 < now;
				if (
					event.status !== 'active' ||
					(notStarted && event.beforeStartDate !== 'allow') ||
					(isEnded && event.afterStartDate !== 'allow')
				) {
					return fail(400, { message: m.error_event_not_open() });
				}

				const applications = listRecords('applications', {
					where: { responder: user.id, event: event.id, excludeStatus: 'trashed' }
				});
				if (applications.length >= event.responseLimit) {
					return fail(400, { message: m.error_application_limit_reached() });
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
				return application;
			});
			if ('id' in result) redirect(303, base + '/application/' + result.id);
			return result;
		} catch (err) {
			if (isRedirect(err)) throw err;
			return fail(400, { message: err instanceof Error ? err.message : m.error_unknown() });
		}
	}
};
