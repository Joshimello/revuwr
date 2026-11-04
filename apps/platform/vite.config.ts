import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

process.env.PUBLIC_BASE_PATH ??= '';
process.env.PUBLIC_ACME ??= 'Revuwr';
process.env.PUBLIC_USER_BIRTHDAY ??= 'hide';
process.env.PUBLIC_USER_COUNTRY ??= 'hide';
process.env.PUBLIC_USER_DEPARTMENT ??= 'hide';
process.env.PUBLIC_USER_OCCUPATION ??= 'hide';

export default defineConfig({
	server: { port: 3001, strictPort: true },
	plugins: [
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			strategy: ['cookie', 'baseLocale']
		}),
		sveltekit()
	],
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}']
	},
	build: {
		commonjsOptions: {
			include: [/@repo-ui/, /node_modules/]
		}
	}
});
