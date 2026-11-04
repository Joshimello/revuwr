import { base } from '$lib/base-path';
import { api } from '$lib/data/client';

export async function syncColleges() {
	const response = await fetch(base + '/api/colleges');
	if (!response.ok) throw new Error('Failed to fetch colleges');
	await api.command('replace-colleges', { colleges: await response.json() });
}

export async function addCollege(college: { en: string; zh: string }) {
	try {
		await api.create('colleges', college);
	} catch (err) {
		throw new Error('Failed to add college');
	}
}

export async function deleteCollege(id: string) {
	try {
		await api.remove('colleges', id);
	} catch (err) {
		throw new Error('Failed to delete college');
	}
}
