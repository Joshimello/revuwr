import { getRecord, DataError } from '@repo/db';
import { readSession } from '@repo/db/auth';
import { download, findFile, findFileById } from '@repo/db/files';
import { reviewForViewer, reviewIsOpen } from '$lib/data/reviews.server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params, cookies }) => {
	const { resource, group, file } = params;
	const entry = resource === 'files' ? findFile(group, file) : findFileById(file);
	if (!entry) return download(undefined);
	if (resource === 'events' && entry.group.kind === 'event' && entry.group.event === group)
		return download(entry, true);
	if (
		resource === 'users' &&
		entry.group.kind === 'avatar' &&
		entry.group.owner === group &&
		locals.user?.id === group
	)
		return download(entry, true);
	if (resource !== 'files') return download(undefined);
	if (entry.group.kind === 'attachment' && locals.user && entry.group.owner === locals.user.id)
		return download(entry);

	const assignment = readSession(cookies, 'reviewer');
	if (!assignment || !entry.group.application) return download(undefined);
	try {
		if (!reviewIsOpen(getRecord('reviews', assignment))) return download(undefined);
		const review = reviewForViewer(assignment);
		const application = review.expand.applications.find(
			(item) => item.id === entry.group.application
		);
		if (!application) return download(undefined);
		if (entry.group.kind === 'review' && entry.group.review === assignment) return download(entry);
		if (
			entry.group.kind === 'attachment' &&
			application.expand.response.some(
				(answer) =>
					answer.expand.question.type === 'file' &&
					Array.isArray(answer.response) &&
					answer.response.some(
						(ref) => ref?.recordId === group && Array.isArray(ref.files) && ref.files.includes(file)
					)
			)
		)
			return download(entry);
	} catch (err) {
		if (!(err instanceof DataError && err.status === 404)) throw err;
	}
	return download(undefined);
};
