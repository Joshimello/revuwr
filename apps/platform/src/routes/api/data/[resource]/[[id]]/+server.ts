import { error, json } from '@sveltejs/kit';
import { DataError, getRecord, listRecords, saveRecord } from '@repo/db';
import { addFileGroup, commitFiles, deleteFileBytes, removeFile, stageFiles } from '@repo/db/files';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, locals }) => {
	if (params.resource === 'colleges' && !params.id) return json(listRecords('colleges'));
	if (params.resource === 'notifications' && !params.id) {
		if (!locals.user) error(401, 'Unauthorized');
		return json(
			listRecords('notifications', { where: { target: locals.user.id }, sort: '-created' }),
			{
				headers: { 'cache-control': 'private, no-store' }
			}
		);
	}
	error(404, 'Not found');
};

export const PATCH: RequestHandler = async ({ request, url, params, locals }) => {
	if (request.headers.get('origin') !== url.origin) error(403, 'Invalid origin');
	if (params.resource !== 'users') error(404, 'Not found');
	if (!locals.user || params.id !== locals.user.id) error(403, 'Access denied');
	const owner = locals.user.id;
	try {
		if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
			const avatar = (await request.formData()).get('avatar');
			if (!(avatar instanceof File)) error(400, 'Missing avatar');
			const staged = await stageFiles([avatar], 'avatar');
			let previous = '';
			const result = commitFiles(staged, () => {
				previous = getRecord('users', owner).avatar;
				const group = addFileGroup({ kind: 'avatar', owner }, staged);
				if (previous) removeFile(previous);
				return saveRecord('users', { avatar: group.file[0] }, owner);
			});
			if (previous) deleteFileBytes(previous);
			return json(result);
		}

		const body = await request.json();
		const fields = [
			'phone',
			'language',
			'disableNotify',
			'country',
			'occupation',
			'department',
			'dept',
			'birthday'
		] as const;
		const update = Object.fromEntries(
			fields.filter((key) => key in body).map((key) => [key, body[key]])
		);
		if (body.avatar === null) {
			const previous = getRecord('users', owner).avatar;
			const result = saveRecord('users', { ...update, avatar: '' }, owner);
			if (previous) {
				removeFile(previous);
				deleteFileBytes(previous);
			}
			return json(result);
		}
		return json(saveRecord('users', update, owner));
	} catch (err) {
		if (err instanceof DataError) error(err.status, err.message);
		throw err;
	}
};
