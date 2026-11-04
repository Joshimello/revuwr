import { error } from '@sveltejs/kit';
import { DataError, getRecord, type RecordFor } from '@repo/db';
import type { ExpandedReviewsResponse } from '../../routes/(main)/application/[id]/types';

export const reviewIsOpen = (review: RecordFor<'reviews'>) =>
	review.status === 'draft' && Date.parse(review.endDate) + 86400000 >= Date.now();

export function reviewRecord(id: string) {
	try {
		return getRecord('reviews', id);
	} catch (err) {
		if (err instanceof DataError && err.status === 404) error(404, 'Review not found');
		throw err;
	}
}

export function reviewForViewer(id: string): ExpandedReviewsResponse {
	const review = getRecord<ExpandedReviewsResponse>('reviews', id, {
		include: 'applications.event,applications.response.question,applications.responder'
	});
	delete (review as Partial<RecordFor<'reviews'>>).accessToken;
	const applications = review.expand.applications
		.filter((application) => application.status !== 'trashed')
		.map((application) => {
			const response = application.expand.response.filter((answer) =>
				review.questions.includes(answer.question)
			);
			const { responder, ...visible } = application.expand;
			const expand = {
				...visible,
				response,
				responder:
					review.shareResponder && responder
						? { name: responder.name, email: responder.email }
						: undefined
			};
			return {
				...application,
				responder: review.shareResponder ? application.responder : '',
				adminNote: '',
				adminColor: '',
				response: response.map((answer) => answer.id),
				expand
			};
		});
	return {
		...review,
		review: Object.fromEntries(
			Object.entries(review.review ?? {}).filter(([id]) =>
				applications.some((app) => app.id === id)
			)
		),
		expand: { ...review.expand, applications }
	};
}

export function requireReview(id: string, subject: string | undefined) {
	if (subject !== id) error(403, 'Review access denied');
	const review = reviewRecord(id);
	if (!reviewIsOpen(review)) error(409, 'Review is closed');
	return review;
}
