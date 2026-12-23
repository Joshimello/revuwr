import { dev } from '$app/env';
import { base } from '$lib/base-path';
import { NTHU_OAUTH_CLIENT_ID, NTHU_OAUTH_CLIENT_SECRET } from '$app/env/private';
import { parseNthuProfile } from '$lib/data/nthu-profile';
import { nthuCallbackUrl } from '$lib/data/nthu-oauth.server';
import { error, redirect } from '@sveltejs/kit';
import { db, saveRecord, schema, transaction } from '@repo/db';
import { startSession } from '@repo/db/auth';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { RequestHandler } from './$types';

async function providerRequest(endpoint: string, body: Record<string, string>) {
	const response = await fetch('https://oauth.ccxp.nthu.edu.tw/v1.1/' + endpoint, {
		method: 'POST',
		body: new URLSearchParams(body),
		redirect: 'error',
		signal: AbortSignal.timeout(10_000)
	});
	if (!response.ok) error(502, 'NTHU sign-in failed');
	return response.json();
}

export const GET: RequestHandler = async ({ url, cookies, params }) => {
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	const expected = cookies.get('revuwr_oauth_state');
	cookies.delete('revuwr_oauth_state', { path: base + '/api/auth/callback' });
	if (!code || !state || state !== expected) error(400, 'Invalid OAuth callback');
	const local = dev && params.provider === 'local';
	if (!local && params.provider !== 'nthu') error(404, 'Unknown provider');

	let resource: unknown;
	if (local) {
		resource = {
			uuid: 'local-dev',
			userid: 'dev-applicant',
			name: 'Dev Applicant',
			name_en: 'Dev Applicant',
			email: 'dev-applicant@example.test',
			success: true,
			inschool: true
		};
	} else {
		if (!NTHU_OAUTH_CLIENT_ID || !NTHU_OAUTH_CLIENT_SECRET)
			error(503, 'NTHU sign-in is unavailable');
		const token = await providerRequest('token.php', {
			client_id: NTHU_OAUTH_CLIENT_ID,
			client_secret: NTHU_OAUTH_CLIENT_SECRET,
			grant_type: 'authorization_code',
			redirect_uri: nthuCallbackUrl(),
			code
		});
		if (typeof token?.access_token !== 'string' || !token.access_token)
			error(400, 'Invalid authorization code');
		resource = await providerRequest('resource.php', { access_token: token.access_token });
	}

	const profile = parseNthuProfile(resource);
	if (!profile) error(403, 'Access restricted to NTHU members');

	const user = transaction(() => {
		const bound = db()
			.select()
			.from(schema.users)
			.where(eq(schema.users.nthuId, profile.uuid))
			.get();
		const existing =
			bound ??
			db()
				.select()
				.from(schema.users)
				.where(
					and(
						isNull(schema.users.guestEvent),
						sql`lower(${schema.users.username}) = ${profile.userid.toLowerCase()}`
					)
				)
				.get();
		if (existing?.nthuId && existing.nthuId !== profile.uuid) error(409, 'Account already linked');
		const contactEmail = profile.email?.trim();
		const emailOwner = contactEmail
			? db()
					.select({ id: schema.users.id })
					.from(schema.users)
					.where(
						and(
							isNull(schema.users.guestEvent),
							sql`lower(${schema.users.email}) = ${contactEmail.toLowerCase()}`
						)
					)
					.get()
			: undefined;
		// Contact email can belong to a different legacy account. Only the provider identity
		// or username can select the account, and a collision must leave both accounts intact.
		const email = emailOwner && emailOwner.id !== existing?.id ? undefined : contactEmail;
		return saveRecord(
			'users',
			{
				username: profile.userid,
				nthuId: profile.uuid,
				email: email || undefined,
				name: profile.name || '',
				nameEn: profile.name_en || '',
				verified: true
			},
			existing?.id
		);
	});

	startSession(cookies, 'applicant', user.id, url.protocol === 'https:');
	redirect(302, base + (user.init ? '/' : '/onboard'));
};
