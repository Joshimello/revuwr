import { base } from '$lib/base-path';
import { redirect } from '@sveltejs/kit';
import { db, schema } from '@repo/db';
import { eq } from 'drizzle-orm';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	const admin = locals.admin && db().select({ id: schema.admins.id, email: schema.admins.email })
		.from(schema.admins).where(eq(schema.admins.id, locals.admin)).get();
	if (!admin) redirect(303, base + '/auth');
	return { admin };
};
