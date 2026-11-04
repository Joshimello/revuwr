import { spawnSync } from 'node:child_process';
import { hashPassword, findAdmin } from './auth';
import { db, schema } from './records';

function readPassword() {
  if (process.env.BOOTSTRAP_ADMIN_PASSWORD) return process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!process.stdin.isTTY) throw new Error('Run interactively or set BOOTSTRAP_ADMIN_PASSWORD');
  const stty = (mode: string) => spawnSync('stty', [mode], { stdio: 'inherit' });
  if (stty('-echo').status !== 0) throw new Error('Could not turn off terminal echo');
  try {
    return prompt('Admin password:');
  } finally {
    stty('echo');
    console.log();
  }
}

const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || prompt('Admin email:'))?.trim().toLowerCase();
const password = readPassword();
if (!email?.includes('@') || !password) throw new Error('An admin email and password are required');
if (findAdmin(email)) throw new Error('An admin with that email already exists');
db()
  .insert(schema.admins)
  .values({ email, passwordHash: await hashPassword(password) })
  .run();
console.log('Admin created');
