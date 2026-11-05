import { base } from '$lib/base-path';
import { parseBirthday } from '$lib/utils/birthday';
import { saveRecord } from '@repo/db';
import { error, isRedirect, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user || (locals.user && locals.user.init)) {
		return redirect(303, base + '/');
	}
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const body = Object.fromEntries(await request.formData()) as Record<string, string>;

		if (!locals.user) {
			return error(403, 'You are not logged in.');
		}

		try {
			saveRecord('users', {
				language: body.language,
				phone: body.phone,
				country: body.country,
				birthday: parseBirthday(body.birthday)?.toString() ?? '',
				occupation: body.occupation,
				department: body.department,
				dept: body.dept,
				init: true
			}, locals.user.id);

			return redirect(303, base + '/?onboard=complete');
		} catch (err) {
			if (isRedirect(err)) {
				return redirect(err.status, err.location);
			}
			if (err instanceof Error) {
				return error(500, err.message);
			} else {
				return error(500, 'An unknown error occurred.');
			}
		}
	}
};
