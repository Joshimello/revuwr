import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './connection';

const database = openDatabase(true);
try {
  migrate(database, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) });
} finally {
  database.$client.close();
}
