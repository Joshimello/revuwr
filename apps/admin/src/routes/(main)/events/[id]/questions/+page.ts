import type { PageLoad } from './$types';
import { api } from '$lib/data/client';
import { error } from '@sveltejs/kit';
import type { ExpandedEvent } from './types';

export const load: PageLoad = async ({ params, fetch }) => {
	try {
		const event = await api.read<ExpandedEvent>('events', params.id, {
			include: 'questions', fetch
		});

		return {
			event: {
				id: event.id,
				name: event.name
			},
			questions: event.expand?.questions || []
		};
	} catch (err) {
		console.error('Failed to load event questions:', err);
		throw error(404, 'Event not found');
	}
};
