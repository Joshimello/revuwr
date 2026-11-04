import { MAIL_ENABLED, RS_API_KEY } from '$app/env/private';
import { getRecord, DataError } from '@repo/db';
import { readSession } from '@repo/db/auth';
import { Resend } from 'resend';
import type { Handle } from '@sveltejs/kit/hooks';
import { paraglideMiddleware } from '$lib/paraglide/server';
import { sequence } from '@sveltejs/kit/hooks';

const paraglideHandle: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request: localizedRequest, locale }) => {
		event.request = localizedRequest;
		return resolve(event, {
			transformPageChunk: ({ html }) => {
				return html.replace('%lang%', locale);
			}
		});
	});

const defaultHandle: Handle = ({ event, resolve }) => {
	const id = readSession(event.cookies, 'applicant');
	event.locals.user = null;
	if (id) {
		try {
			event.locals.user = getRecord('users', id);
		} catch (error) {
			if (!(error instanceof DataError && error.status === 404)) throw error;
		}
	}
	event.locals.rs =
		RS_API_KEY && MAIL_ENABLED === 'true' ? new Resend(RS_API_KEY) : null;
	return resolve(event);
};

export const handle: Handle = sequence(paraglideHandle, defaultHandle);
