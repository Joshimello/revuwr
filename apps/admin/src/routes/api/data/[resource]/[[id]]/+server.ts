import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	DataError,
	db,
	deleteRecord,
	getRecord,
	listRecords,
	randomToken,
	saveRecord,
	schema,
	transaction,
	type Resource
} from '@repo/db';
import {
	endSession,
	hashPassword,
	revokeSessions,
	startSession,
	verifyPassword
} from '@repo/db/auth';
import { addFileGroup, commitFiles, deleteFileBytes, removeFile, stageFiles } from '@repo/db/files';
import { PUBLIC_PLATFORM_URL } from '$app/env/public';
import { copyEvent } from '$lib/server/copy-event';
import { mailGuestDecisions } from '$lib/server/guest-mail';
import { validateActivityDateLimits } from '@repo/form-schema';
import { eq } from 'drizzle-orm';

const resources = new Set<Resource>([
	'answers',
	'applications',
	'colleges',
	'events',
	'notifications',
	'questions',
	'reviews',
	'users'
]);

function setDecision(id: string, status: 'approved' | 'editsRequested' | 'rejected') {
	const application = getRecord('applications', id);
	if (application.status === status) return application;
	if (['draft', 'trashed', 'withdrawn'].includes(application.status))
		throw new DataError(409, 'Application cannot be decided in its current state');
	const event = getRecord('events', application.event);
	let serial = application.serial;
	if (status === 'approved' && !serial) {
		serial = event.approvedCount + 1;
		saveRecord('events', { approvedCount: serial }, event.id);
	}
	const updated = saveRecord('applications', { status, serial }, id);
	const message =
		status === 'approved'
			? `${event.responsePrefix}${String(serial).padStart(3, '0')} has been approved.`
			: `Application for ${event.name} has been ${status === 'rejected' ? 'rejected' : 'returned for edits'}.`;
	saveRecord('notifications', {
		application: id,
		target: application.responder,
		message,
		link: status === 'editsRequested' ? `${PUBLIC_PLATFORM_URL}/application/${id}` : ''
	});
	return updated;
}

const handle: RequestHandler = async ({ params, request, locals, url, cookies }) => {
	const { resource, id } = params;
	const method = request.method;
	try {
		if (method !== 'GET' && request.headers.get('origin') !== url.origin)
			error(403, 'Invalid origin');
		if (!locals.admin) error(401, 'Unauthorized');

		if (resource === 'command' && method === 'POST') {
			const input = await request.json();
			switch (id) {
				case 'logout':
					endSession(cookies, 'admin');
					return json({});
				case 'password': {
					const admin = db()
						.select()
						.from(schema.admins)
						.where(eq(schema.admins.id, locals.admin))
						.get();
					if (!admin || !(await verifyPassword(input.oldPassword, admin.passwordHash)))
						error(403, 'Incorrect current password');
					const passwordHash = await hashPassword(input.password);
					transaction(() => {
						const result = db()
							.update(schema.admins)
							.set({ passwordHash })
							.where(eq(schema.admins.passwordHash, admin.passwordHash))
							.returning({ id: schema.admins.id })
							.get();
						if (!result) throw new DataError(409, 'Password already changed');
						revokeSessions('admin', admin.id);
						startSession(cookies, 'admin', admin.id, url.protocol === 'https:');
					});
					return json({});
				}
				case 'decision': {
					if (!['approved', 'editsRequested', 'rejected'].includes(input.status))
						error(400, 'Invalid decision');
					const ids = input.ids as string[];
					const { changed, applications } = transaction(() => {
						const changed = ids.filter(
							(id) => getRecord('applications', id).status !== input.status
						);
						return { changed, applications: ids.map((id) => setDecision(id, input.status)) };
					});
					await mailGuestDecisions(changed, input.status);
					return json(applications);
				}
				case 'remove-user-data':
					transaction(() => {
						for (const application of listRecords('applications', {
							where: { responder: input.id }
						}))
							deleteRecord('applications', application.id);
						if (input.removeAccount) {
							revokeSessions('applicant', input.id);
							deleteRecord('users', input.id);
						}
					});
					return json({});
				case 'rotate-review':
					return json(
						transaction(() => {
							revokeSessions('reviewer', input.id);
							return saveRecord('reviews', { accessToken: randomToken() }, input.id);
						})
					);
				case 'end-event':
					return json(
						transaction(() => {
							saveRecord(
								'events',
								{ endDate: input.endDate, afterStartDate: 'disallow' },
								input.id
							);
							const drafts = listRecords('applications', {
								where: { event: input.id, status: 'draft' }
							});
							for (const app of drafts) saveRecord('applications', { status: 'withdrawn' }, app.id);
							return { count: drafts.length };
						})
					);
				case 'copy-event':
					if (typeof input?.id !== 'string' || typeof input.name !== 'string' || !input.name.trim())
						error(400, 'A source event and name are required');
					return json(copyEvent(input.id, input.name.trim()));
				case 'replace-colleges':
					if (
						!Array.isArray(input.colleges) ||
						!input.colleges.length ||
						input.colleges.some(
							(college: { en?: unknown; zh?: unknown }) =>
								typeof college?.en !== 'string' || typeof college?.zh !== 'string'
						)
					)
						error(400, 'Invalid college list');
					transaction(() => {
						db().delete(schema.colleges).run();
						for (const college of input.colleges) saveRecord('colleges', college);
					});
					return json({});
				case 'batch-update':
					if (!['applications', 'users'].includes(input.resource)) error(400, 'Invalid resource');
					return json(
						transaction(() =>
							(input.ids as string[]).map((id) => saveRecord(input.resource, input.data, id))
						)
					);
				default:
					error(404, 'Unknown command');
			}
		}

		if (!resources.has(resource as Resource)) error(404, 'Unknown resource');
		const table = resource as Exclude<Resource, 'files'>;
		if (method === 'GET') {
			const query = JSON.parse(url.searchParams.get('query') ?? '{}');
			if (
				query.include &&
				(typeof query.include !== 'string' ||
					query.include.length > 250 ||
					query.include.split(',').some((part: string) => part.split('.').length > 4))
			) {
				error(400, 'Invalid include');
			}
			return json(id ? getRecord(table, id, query) : listRecords(table, query), {
				headers: { 'cache-control': 'private, no-store' }
			});
		}
		if (method === 'DELETE' && id) {
			transaction(() => deleteRecord(table, id));
			return new Response(null, { status: 204 });
		}
		if ((method !== 'POST' || id) && (method !== 'PATCH' || !id)) error(405, 'Method not allowed');
		const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
		const input = multipart ? Object.fromEntries(await request.formData()) : await request.json();
		if (table === 'events' && input.image instanceof File && id) {
			const staged = await stageFiles([input.image], 'event');
			let previous = '';
			const result = commitFiles(staged, () => {
				previous = getRecord('events', id).image;
				const group = addFileGroup({ kind: 'event', event: id }, staged);
				if (previous) removeFile(previous);
				return saveRecord('events', { ...input, image: group.file[0] }, id);
			});
			if (previous) deleteFileBytes(previous);
			return json(result);
		}
		delete input.passwordHash;
		delete input.nthuId;
		delete input.guestEvent;
		return json(
			transaction(() => {
				if (
					table === 'questions' &&
					input.options !== undefined &&
					(input.type ?? (id && getRecord('questions', id).type)) === 'activity'
				) {
					const dateError = validateActivityDateLimits(input.options);
					if (dateError) error(400, dateError);
				}
				if (table === 'reviews') {
					delete input.accessToken;
					if (
						!id ||
						('reviewerEmail' in input &&
							getRecord('reviews', id).reviewerEmail !== input.reviewerEmail)
					) {
						input.accessToken = randomToken();
						if (id) revokeSessions('reviewer', id);
					}
				}
				if (table === 'events' && id && typeof input.appendQuestion === 'string') {
					input.questions = [...getRecord('events', id).questions, input.appendQuestion];
				}
				return saveRecord(table, input, id);
			})
		);
	} catch (err) {
		if (err instanceof DataError) error(err.status, err.message);
		if (err instanceof SyntaxError) error(400, 'Invalid request data');
		throw err;
	}
};
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
