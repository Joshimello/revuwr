import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_BASE_PATH: { public: true, static: true, schema: (value) => value ?? '' },
	PUBLIC_PLATFORM_URL: { public: true, static: true, schema: (value) => value ?? 'http://localhost:3001' },
	MAIL_ENABLED: { schema: (value) => value },
	RS_API_KEY: { schema: (value) => value }
});
