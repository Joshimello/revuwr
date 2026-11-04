import { env } from '$env/dynamic/private';

export function nthuCallbackUrl() {
	return env.NTHU_OAUTH_REDIRECT_URI || 'https://fsga.et.nthu.edu.tw/api/auth/callback/nthu';
}
