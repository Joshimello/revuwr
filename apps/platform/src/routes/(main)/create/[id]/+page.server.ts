import { applicationSummary } from '$lib/server/application-summary';
import { createApplication } from '$lib/server/create-application';
import { base } from '$lib/base-path';
import { getRecord, listRecords } from '@repo/db';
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
}>;

export const load = async ({ locals, params }) => {
	try {
		const event = getRecord<Event>(Collections.Events, params.id);

		// A guest account belongs to one event; anywhere else its holder is a signed-out visitor.
		const user =
			locals.user?.guestEvent && locals.user.guestEvent !== event.id ? null : locals.user;

		let applications: ReturnType<typeof applicationSummary>[] = [];
		if (user) {
			const rawApplications = listRecords<ExpandedApplicationsForCreate>(Collections.Applications, {
				where: { responder: user.id, event: event.id, excludeStatus: 'trashed' },
				include: 'response,event'
			});

			applications = rawApplications.map(applicationSummary);
		}

		return {
			event: event,
			user,
			applications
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
			const result = createApplication(params.id, user);
			if ('id' in result) redirect(303, base + '/application/' + result.id);
			return fail(400, result);
		} catch (err) {
			if (isRedirect(err)) throw err;
			return fail(400, { message: err instanceof Error ? err.message : m.error_unknown() });
		}
	}
};
