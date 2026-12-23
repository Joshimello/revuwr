import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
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
		tailwindcss(),
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			strategy: ['cookie', 'preferredLanguage', 'baseLocale']
		}),
		sveltekit({
			adapter: adapter(),
			alias: { $lib: './src/lib' },
			paths: { base: (process.env.PUBLIC_BASE_PATH || '') as '' | `/${string}`, origin: process.env.APP_ORIGIN }
		})
	],
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}']
	}
});
