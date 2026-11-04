import { readSession } from '@repo/db/auth';
import type { Handle } from '@sveltejs/kit';

export const handle: Handle = ({ event, resolve }) => {
	event.locals.admin = readSession(event.cookies, 'admin');
	return resolve(event);
};
