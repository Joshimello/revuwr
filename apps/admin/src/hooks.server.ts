import { paraglideMiddleware } from '$lib/paraglide/server';
import { readSession } from '@repo/db/auth';
import type { Handle } from '@sveltejs/kit/hooks';

export const handle: Handle = ({ event, resolve }) => {
	event.locals.admin = readSession(event.cookies, 'admin');
	return paraglideMiddleware(event.request, ({ request, locale }) => {
		event.request = request;
		return resolve(event, {
			transformPageChunk: ({ html }) => html.replace('%lang%', locale)
		});
	});
};
