import { findAdmin, findApplicant, hashPassword } from './auth';
import { db, saveRecord, schema, transaction } from './records';

if (process.env.NODE_ENV === 'production' || process.env.DATA_DIR) {
  throw new Error('Development seed is only available for the workspace database');
}

const passwordHash = await hashPassword('revuwr-local-dev');
transaction(() => {
  if (!findAdmin('admin@example.test')) {
    db().insert(schema.admins).values({ email: 'admin@example.test', passwordHash }).run();
  }
  if (!findApplicant('applicant')) {
    saveRecord('users', {
      username: 'applicant',
      email: 'applicant@example.test',
      name: 'Dev Applicant',
      init: true,
      passwordHash
    });
  }
});
