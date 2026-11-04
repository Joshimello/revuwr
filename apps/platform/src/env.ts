import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_BASE_PATH: { public: true, static: true, schema: (value) => value ?? '' },
	PUBLIC_ACME: { public: true, static: true, schema: (value) => value ?? 'Revuwr' },
	PUBLIC_USER_BIRTHDAY: { public: true, static: true, schema: (value) => value ?? 'hide' },
	PUBLIC_USER_COUNTRY: { public: true, static: true, schema: (value) => value ?? 'hide' },
	PUBLIC_USER_DEPARTMENT: { public: true, static: true, schema: (value) => value ?? 'hide' },
	PUBLIC_USER_OCCUPATION: { public: true, static: true, schema: (value) => value ?? 'hide' },
	MAIL_ENABLED: { schema: (value) => value },
	RS_API_KEY: { schema: (value) => value },
	NTHU_OAUTH_CLIENT_ID: { schema: (value) => value },
	NTHU_OAUTH_CLIENT_SECRET: { schema: (value) => value },
	NTHU_OAUTH_REDIRECT_URI: { schema: (value) => value }
});
