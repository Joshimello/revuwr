import { defineConfig } from '@playwright/test';

export const adminOrigin = process.env.TEST_ADMIN_ORIGIN || 'http://localhost:13200';
export const platformOrigin = process.env.TEST_PLATFORM_ORIGIN || 'http://localhost:13201';

export default defineConfig({
	testDir: './e2e',
	workers: 1,
	timeout: 90_000,
	use: { actionTimeout: 15_000, trace: 'retain-on-failure' },
	webServer: process.env.TEST_ADMIN_ORIGIN
		? undefined
		: {
				command: 'bun e2e/start-stack.ts',
				url: adminOrigin + '/auth',
				timeout: 90_000
			}
});
