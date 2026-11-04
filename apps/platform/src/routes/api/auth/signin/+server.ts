import { NTHU_OAUTH_CLIENT_ID } from '$app/env/private';
import { nthuCallbackUrl } from '$lib/data/nthu-oauth.server';
import { dev } from '$app/env';
import { base } from '$lib/base-path';
import { error, redirect } from '@sveltejs/kit';
import { randomToken } from '@repo/db';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ cookies, url }) => {
	const state = randomToken();
	cookies.set('revuwr_oauth_state', state, {
		path: base + '/api/auth/callback', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 600
	});
	if (dev) redirect(302, base + '/api/auth/callback/local?code=dev&state=' + state);
	if (!NTHU_OAUTH_CLIENT_ID) error(503, 'NTHU sign-in is unavailable');
	const endpoint = new URL('https://oauth.ccxp.nthu.edu.tw/v1.1/authorize.php');
	endpoint.search = new URLSearchParams({
		client_id: NTHU_OAUTH_CLIENT_ID,
		response_type: 'code',
		redirect_uri: nthuCallbackUrl(),
		scope: 'uuid inschool userid name email',
		ui_locales: 'zh-TW',
		state
	}).toString();
	redirect(302, endpoint, { external: [endpoint.origin] });
};
