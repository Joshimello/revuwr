import { spawnSync } from 'node:child_process';
import { createInterface, type Interface } from 'node:readline/promises';
import { hashPassword, findAdmin } from './auth';
import { db, schema } from './records';

async function readPassword(input: Interface) {
  const stty = (mode: string) => spawnSync('stty', [mode], { stdio: 'inherit' });
  const interrupt = () => {
    stty('echo');
    process.exit(130);
  };
  if (stty('-echo').status !== 0) throw new Error('Could not turn off terminal echo');
  process.once('SIGINT', interrupt);
  try {
    return await input.question('Admin password: ');
  } finally {
    process.removeListener('SIGINT', interrupt);
    stty('echo');
    process.stderr.write('\n');
  }
}

let email = process.env.BOOTSTRAP_ADMIN_EMAIL;
let password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
if (!email || !password) {
  if (!process.stdin.isTTY)
    throw new Error('Run interactively or set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD');
  const input = createInterface({ input: process.stdin, output: process.stderr, terminal: false });
  try {
    email ||= await input.question('Admin email: ');
    password ||= await readPassword(input);
  } finally {
    input.close();
  }
}
email = email?.trim().toLowerCase();
if (!email?.includes('@') || !password) throw new Error('An admin email and password are required');
if (findAdmin(email)) throw new Error('An admin with that email already exists');
db()
  .insert(schema.admins)
  .values({ email, passwordHash: await hashPassword(password) })
  .run();
console.log('Admin created');
