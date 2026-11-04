import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const data = mkdtempSync(join(tmpdir(), 'revuwr-e2e-'));
const env = {
	...process.env,
	DATA_DIR: data,
	MAIL_ENABLED: 'false',
	PUBLIC_BASE_PATH: '',
	PUBLIC_PLATFORM_URL: 'http://localhost:13201',
	BOOTSTRAP_ADMIN_EMAIL: 'admin@example.test',
	BOOTSTRAP_ADMIN_PASSWORD: 'revuwr-local-dev'
};
const bun = process.execPath;
function initialize(script: string) {
	const child = Bun.spawnSync([bun, 'packages/db/' + script], {
		cwd: root,
		env,
		stdout: 'inherit',
		stderr: 'inherit'
	});
	if (!child.success) throw new Error('Test database setup failed');
}

const processes: Bun.Subprocess[] = [];
function cleanup() {
	for (const child of processes) child.kill();
	rmSync(data, { recursive: true, force: true });
}
process.on('SIGTERM', () => {
	cleanup();
	process.exit(0);
});
process.on('SIGINT', () => {
	cleanup();
	process.exit(0);
});

try {
	initialize('migrate.ts');
	initialize('bootstrap.ts');
	for (const [app, port] of [
		['platform', '13201'],
		['admin', '13200']
	]) {
		processes.push(
			Bun.spawn([bun, '--bun', 'vite', 'dev', '--port', port, '--strictPort'], {
				cwd: join(root, 'apps', app),
				env,
				stdout: 'inherit',
				stderr: 'inherit'
			})
		);
	}
	process.exitCode = await Promise.race(processes.map((child) => child.exited));
} finally {
	cleanup();
}
