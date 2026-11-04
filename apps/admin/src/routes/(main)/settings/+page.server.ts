import { listRecords } from '@repo/db';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.admin) error(401, 'Unauthorized');
	return { colleges: listRecords('colleges') };
};
