import type { UsersResponse } from '@repo/db/types';
import type { Resend } from 'resend';

declare global {
	namespace App {
		interface Locals {
			user: UsersResponse | null;
			rs: Resend | null;
		}
	}
}

export {};
