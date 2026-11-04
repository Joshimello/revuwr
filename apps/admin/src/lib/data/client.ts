import { base } from '$lib/base-path';
import type { Query, Resource, RecordFor } from '@repo/db';

type Options = Query & { fetch?: typeof fetch };
type Payload = object | FormData;

async function request<T>(
	path: string,
	method: string,
	body?: Payload,
	options: Options = {}
): Promise<T> {
	const { fetch: send = fetch, ...query } = options;
	const params = new URLSearchParams();
	if (Object.keys(query).length) params.set('query', JSON.stringify(query));
	const url = base + '/api/data/' + path + (params.size ? '?' + params : '');
	const multipart = body instanceof FormData;
	const response = await send(url, {
		method,
		body: multipart ? body : body && JSON.stringify(body),
		headers: body && !multipart ? { 'content-type': 'application/json' } : undefined
	});
	if (!response.ok) {
		const data = await response.json().catch(() => ({}));
		throw new Error(data.message || 'Request failed');
	}
	return response.status === 204 ? (undefined as T) : response.json();
}

type Result<T, R extends Resource> = [T] extends [never] ? RecordFor<R> : T;

function requiredId(id: string | undefined) {
	if (!id) throw new Error('Missing record ID');
	return id;
}

export const api = {
	read<T = never, R extends Resource = Resource>(
		resource: R,
		id: string | undefined,
		options?: Options
	) {
		return request<Result<T, R>>(
			resource + '/' + encodeURIComponent(requiredId(id)),
			'GET',
			undefined,
			options
		);
	},
	list<T = never, R extends Resource = Resource>(resource: R, options?: Options) {
		return request<Result<T, R>[]>(resource, 'GET', undefined, options);
	},
	async page<T = never, R extends Resource = Resource>(
		resource: R,
		page: number,
		size: number,
		options?: Options
	) {
		const rows = await request<Result<T, R>[]>(resource, 'GET', undefined, options);
		return { items: rows.slice((page - 1) * size, page * size), totalItems: rows.length };
	},
	create<R extends Resource>(resource: R, body: Payload) {
		return request<RecordFor<R>>(resource, 'POST', body);
	},
	update<R extends Resource>(resource: R, id: string | undefined, body: Payload) {
		return request<RecordFor<R>>(
			resource + '/' + encodeURIComponent(requiredId(id)),
			'PATCH',
			body
		);
	},
	remove(resource: Resource, id: string | undefined) {
		return request<void>(resource + '/' + encodeURIComponent(requiredId(id)), 'DELETE');
	},
	command<T>(name: string, body: Payload) {
		return request<T>('command/' + name, 'POST', body);
	}
};

export function fileUrl(resource: string, group: string, file: string) {
	return base + '/api/files/' + [resource, group, file].map(encodeURIComponent).join('/');
}
