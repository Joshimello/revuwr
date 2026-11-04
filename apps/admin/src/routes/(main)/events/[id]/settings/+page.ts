import type { PageLoad } from './$types';
import { api } from '$lib/data/client';
import { error } from '@sveltejs/kit';
import {
	Collections,
	type EventsResponse,
	type QuestionsResponse
} from '@repo/db/types';

export type EventSettings = Omit<
	EventsResponse,
	'startDate' | 'endDate' | 'status' | 'targetAudience' | 'beforeStartDate' | 'afterStartDate'
> & {
	startDate: Date | null;
	endDate: Date | null;
	status: string;
	targetAudience: string;
	beforeStartDate: string;
	afterStartDate: string;
};

export const load: PageLoad = async ({ params, fetch }) => {
	try {
		const event = await api.read<EventsResponse<unknown, { [Collections.Questions]: QuestionsResponse }>>(Collections.Events, params.id, {
				include: Collections.Questions,
				fetch
			});

		return {
			event: {
				...event,
				startDate: event.startDate ? new Date(event.startDate) : null,
				endDate: event.endDate ? new Date(event.endDate) : null
			} as EventSettings,
			questions: event.expand?.[Collections.Questions]
		};
	} catch (err) {
		if (err instanceof Error) {
			throw error(500, err.message);
		} else {
			throw error(500, JSON.stringify(err));
		}
	}
};
