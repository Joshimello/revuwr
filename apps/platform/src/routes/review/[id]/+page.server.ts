import { timingSafeEqual } from 'node:crypto';
import { base } from '$lib/base-path';
import { error, redirect } from '@sveltejs/kit';
import { getRecord, saveRecord, transaction } from '@repo/db';
import { readSession, startSession } from '@repo/db/auth';
import { addFileGroup, commitFiles, stageFiles } from '@repo/db/files';
import {
	requireReview,
	reviewForViewer,
	reviewIsOpen,
	reviewRecord
} from '$lib/data/reviews.server';
import type { Actions, PageServerLoad } from './$types';

function matches(expected: string, provided: string) {
	const left = Buffer.from(expected);
	const right = Buffer.from(provided);
	return left.length === right.length && timingSafeEqual(left, right);
}

export const load: PageServerLoad = ({ params, cookies, url, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
	const token = url.searchParams.get('token');
	const subject = readSession(cookies, 'reviewer');
	const review = reviewRecord(params.id);

	if (token !== null) {
		transaction(() => {
			const current = reviewRecord(params.id);
			if (!matches(current.accessToken, token)) error(403, 'Review access denied');
			if (!reviewIsOpen(current)) redirect(303, base + '/review/completed');
			startSession(cookies, 'reviewer', current.id, url.protocol === 'https:');
		});
		redirect(303, base + '/review/' + params.id);
	}
	if (subject !== params.id) error(403, 'Review access denied');
	if (!reviewIsOpen(review)) redirect(303, base + '/review/completed');
	return { reviewRequest: reviewForViewer(params.id) };
};

export const actions: Actions = {
	submit({ params, cookies }) {
		transaction(() => {
			requireReview(params.id, readSession(cookies, 'reviewer'));
			saveRecord('reviews', { status: 'submitted' }, params.id);
		});
		return { success: true };
	},
	async review({ request, params, cookies }) {
		requireReview(params.id, readSession(cookies, 'reviewer'));
		const form = await request.formData();
		const applicationId = form.get('applicationId')?.toString() ?? '';
		const status = form.get('action')?.toString() ?? '';
		const comment = form.get('comment')?.toString() ?? '';
		if (!['approved', 'rejected', 'editsRequested'].includes(status)) error(400, 'Invalid action');
		const files = form
			.getAll('files')
			.filter((file): file is File => file instanceof File && file.size > 0);
		const staged = files.length ? await stageFiles(files, 'review') : [];
		const record = commitFiles(staged, () => {
			const review = requireReview(params.id, readSession(cookies, 'reviewer'));
			if (
				!review.applications.includes(applicationId) ||
				getRecord('applications', applicationId).status === 'trashed'
			) {
				error(403, 'Application is outside this assignment');
			}
			const group = staged.length
				? addFileGroup({ kind: 'review', review: params.id, application: applicationId }, staged)
				: undefined;
			saveRecord(
				'reviews',
				{
					review: {
						...((review.review as object) || {}),
						[applicationId]: {
							status,
							comment,
							files:
								group?.file.map((file) => ({ collectionId: 'files', recordId: group.id, file })) ??
								[]
						}
					}
				},
				params.id
			);
			return reviewForViewer(params.id);
		});
		return { record };
	}
};
