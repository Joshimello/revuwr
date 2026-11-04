import { base } from '$lib/base-path';
import { redirect } from '@sveltejs/kit';
import { endSession } from '@repo/db/auth';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ cookies }) => {
	endSession(cookies, 'applicant');
	redirect(303, base + '/');
};
