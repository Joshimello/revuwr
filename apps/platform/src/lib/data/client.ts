import { base } from '$lib/base-path';
import type { RecordFor } from '@repo/db';

async function read<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		throw new Error(data.message || 'Request failed');
	}
	return response.json();
}

export const api = {
	async list<R extends 'colleges' | 'notifications'>(resource: R) {
		return read<RecordFor<R>[]>(await fetch(base + '/api/data/' + resource));
	},
	async update(resource: 'users', id: string, body: object | FormData) {
		const multipart = body instanceof FormData;
		return read<RecordFor<'users'>>(
			await fetch(base + '/api/data/' + resource + '/' + encodeURIComponent(id), {
				method: 'PATCH',
				body: multipart ? body : JSON.stringify(body),
				headers: multipart ? undefined : { 'content-type': 'application/json' }
			})
		);
	}
};

export function fileUrl(resource: string, group: string, file: string) {
	return base + '/api/files/' + [resource, group, file].map(encodeURIComponent).join('/');
}
