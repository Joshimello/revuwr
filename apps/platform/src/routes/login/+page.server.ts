import { fail, redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import { findApplicant, startSession, verifyPassword } from '@repo/db/auth';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const data = await request.formData();
		const username = data.get('username')?.toString() ?? '';
		const password = data.get('password');
		const user = username ? findApplicant(username) : undefined;
		if (!(await verifyPassword(password, user?.passwordHash)) || !user) {
			return fail(400, { error: 'Invalid username or password', username });
		}
		startSession(cookies, 'applicant', user.id, url.protocol === 'https:');
		redirect(303, base + '/');
	}
};
