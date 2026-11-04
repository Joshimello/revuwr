import { error } from '@sveltejs/kit';
import { download, findFile, findFileById } from '@repo/db/files';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, params }) => {
	if (!locals.admin) error(401, 'Unauthorized');
	const entry =
		params.resource === 'files' ? findFile(params.group, params.file) : findFileById(params.file);
	if (params.resource === 'events' && entry?.group.event === params.group)
		return download(entry, true);
	if (
		params.resource === 'users' &&
		entry?.group.kind === 'avatar' &&
		entry.group.owner === params.group
	)
		return download(entry, true);
	return download(params.resource === 'files' ? entry : undefined);
};
