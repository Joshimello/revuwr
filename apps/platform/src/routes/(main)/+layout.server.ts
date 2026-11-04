import { base } from '$lib/base-path';
import { redirect } from '@sveltejs/kit';

export const load = async ({ locals, url }) => {
	const path = url.pathname.slice(base.length);
	if (!locals.user && path !== '/' && !path.startsWith('/create/')) {
		return redirect(302, base + '/');
	}

	return {
		user: locals.user
	};
};
