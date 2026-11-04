import { api } from '$lib/data/client';
import { toast } from 'svelte-sonner';
import type { CreateUserDetails, ExpandedUsersResponse } from './types';

export const getAllUsers = async () => {
	try {
		const records = await api.list<ExpandedUsersResponse>('users', {
			include: 'applications'
		});
		toast.success('Users loaded');
		return records;
	} catch (err) {
		console.error(err);
		if (err instanceof Error) {
			toast.error(err.message);
		} else {
			toast.error('An error occurred');
		}
	}
};

export const createUser = async (details: CreateUserDetails, cb?: () => void) => {
	try {
		await api.create('users', {
			username: details.userId,
			name: details.name,
			email: details.email,
			password: details.password,
			passwordConfirm: details.password,
			init: false
		});
		toast.success('User created');
		if (cb) cb();
	} catch (err) {
		console.error(err);
		if (err instanceof Error) {
			toast.error(err.message);
		} else {
			toast.error('Unknown error');
		}
	}
};

export const deleteUser = async (userId: string, deleteUserAccount: boolean = false) => {
	await api.command('remove-user-data', { id: userId, removeAccount: deleteUserAccount });
	return deleteUserAccount ? 'User and all data deleted' : 'User associated data deleted';
};
