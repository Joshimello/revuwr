import { NTHU_OAUTH_REDIRECT_URI } from '$app/env/private';

export function nthuCallbackUrl() {
	return NTHU_OAUTH_REDIRECT_URI || 'https://fsga.et.nthu.edu.tw/api/auth/callback/nthu';
}
