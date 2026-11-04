import { readSession } from '@repo/db/auth';
import { requireReview, reviewForViewer } from '$lib/data/reviews.server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, cookies, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
	requireReview(params.id, readSession(cookies, 'reviewer'));
	return { reviewRequest: reviewForViewer(params.id) };
};
