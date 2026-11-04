import { base } from '$app/paths';
import { fail, redirect } from '@sveltejs/kit';
import { findAdmin, startSession, verifyPassword } from '@repo/db/auth';
import type { Actions } from './$types';

export const actions: Actions = {
	async default({ request, cookies, url }) {
		const data = await request.formData();
		const email = data.get('email')?.toString() ?? '';
		const admin = email ? findAdmin(email) : undefined;
		if (!(await verifyPassword(data.get('password'), admin?.passwordHash)) || !admin) {
			return fail(401, { error: 'Invalid credentials', email });
		}
		startSession(cookies, 'admin', admin.id, url.protocol === 'https:');
		redirect(303, base + '/');
	}
};
