import { findAdmin, hashPassword } from './auth';
import { db, schema, transaction } from './records';

if (process.env.NODE_ENV === 'production' || process.env.DATA_DIR) {
  throw new Error('Development seed is only available for the workspace database');
}

const passwordHash = await hashPassword('revuwr-local-dev');
transaction(() => {
  if (!findAdmin('admin@example.test')) {
    db().insert(schema.admins).values({ email: 'admin@example.test', passwordHash }).run();
  }
});
