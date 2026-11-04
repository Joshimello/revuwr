import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from './schema';

const require = createRequire(import.meta.url);

export const dataDir = resolve(
  process.env.DATA_DIR || fileURLToPath(new URL('../../.data', import.meta.url))
);
export const databasePath = resolve(dataDir, 'revuwr.sqlite');

export function openDatabase(migrate = false) {
  // Load the native binding from node_modules in the bundled server.
  const Database = require('better-sqlite3') as typeof import('better-sqlite3');
  if (migrate) mkdirSync(dirname(databasePath), { recursive: true });
  const sqlite = new Database(databasePath, { fileMustExist: !migrate, timeout: 5000 });
  sqlite.pragma('foreign_keys = ON');
  if (process.env.NODE_ENV === 'production') {
    const { version } = sqlite
      .prepare<[], { version: string }>('SELECT sqlite_version() AS version')
      .get()!;
    const [major, minor, patch] = version.split('.').map(Number);
    if (major < 3 || (major === 3 && (minor < 51 || (minor === 51 && patch < 3)))) {
      sqlite.close();
      throw new Error('Production requires SQLite 3.51.3 or newer for shared WAL access');
    }
    if (migrate) sqlite.pragma('journal_mode = WAL');
  }
  return drizzle(sqlite, { schema });
}

let connection: ReturnType<typeof openDatabase> | undefined;
export const db = () => (connection ??= openDatabase());
