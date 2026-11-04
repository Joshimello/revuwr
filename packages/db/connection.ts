import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from './schema';

const require = createRequire(import.meta.url);

export const dataDir = resolve(
  process.env.DATA_DIR || fileURLToPath(new URL('../../.data', import.meta.url))
);
export const databasePath = resolve(dataDir, 'revuwr.sqlite');

export function openDatabase(migrate = false) {
  // SvelteKit loads the server manifest in Node at build time.
  const { Database } = require('bun:sqlite') as typeof import('bun:sqlite');
  const { drizzle } = require('drizzle-orm/bun-sqlite') as typeof import('drizzle-orm/bun-sqlite');
  if (migrate) mkdirSync(dirname(databasePath), { recursive: true });
  const sqlite = new Database(databasePath, { create: migrate, strict: true });
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec('PRAGMA busy_timeout = 5000');
  if (process.env.NODE_ENV === 'production') {
    const { version } = sqlite
      .query<{ version: string }, []>('SELECT sqlite_version() AS version')
      .get()!;
    const [major, minor, patch] = version.split('.').map(Number);
    if (major < 3 || (major === 3 && (minor < 51 || (minor === 51 && patch < 3)))) {
      sqlite.close();
      throw new Error('Production requires SQLite 3.51.3 or newer for shared WAL access');
    }
    if (migrate) sqlite.exec('PRAGMA journal_mode = WAL');
  }
  return drizzle(sqlite, { schema });
}

let connection: ReturnType<typeof openDatabase> | undefined;
export const db = () => (connection ??= openDatabase());
