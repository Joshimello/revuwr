import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

process.env.PUBLIC_BASE_PATH ??= '';
process.env.PUBLIC_PLATFORM_URL ??= 'http://localhost:3001';

export default defineConfig({
	server: { port: 3000, strictPort: true },
	plugins: [
		tailwindcss(),
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			strategy: ['url', 'baseLocale']
		}),
		sveltekit({
			adapter: adapter(),
			alias: { $lib: './src/lib' },
			paths: { base: (process.env.PUBLIC_BASE_PATH || '') as '' | `/${string}`, origin: process.env.APP_ORIGIN }
		})
	],
	test: { include: ['src/**/*.{test,spec}.{js,ts}'] }
});
