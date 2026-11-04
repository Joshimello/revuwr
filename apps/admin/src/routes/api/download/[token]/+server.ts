import { download, findSharedFile } from '@repo/db/files';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => download(findSharedFile(params.token));
