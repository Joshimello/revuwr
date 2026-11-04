import { base } from '$lib/base-path';
import { fail, redirect } from '@sveltejs/kit';
import { findAdmin, reserveAdminLogin, startSession, verifyPassword } from '@repo/db/auth';
import type { Actions } from './$types';

export const actions: Actions = {
	async default({ request, cookies, url, getClientAddress, setHeaders }) {
		const data = await request.formData();
		const value = data.get('email');
		const email = typeof value === 'string' ? value.trim() : '';
		if (!email || email.length > 254) return fail(401, { error: 'Invalid credentials', email: '' });
		const retryAfter = reserveAdminLogin(email, getClientAddress());
		if (retryAfter) {
			setHeaders({ 'retry-after': String(retryAfter) });
			return fail(429, { error: 'Too many sign-in attempts. Try again later.', email });
		}
		const admin = findAdmin(email);
		if (!(await verifyPassword(data.get('password'), admin?.passwordHash)) || !admin) {
			return fail(401, { error: 'Invalid credentials', email });
		}
		startSession(cookies, 'admin', admin.id, url.protocol === 'https:');
		redirect(303, base + '/events');
	}
};
