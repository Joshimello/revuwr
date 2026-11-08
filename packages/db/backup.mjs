import { DeleteObjectCommand, S3Client, paginateListObjectsV2 } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import Database from 'better-sqlite3';
import { createReadStream, createWriteStream, lstatSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { ZipFile } from 'yazl';

const day = 24 * 60 * 60 * 1000;
const retryDelay = 15 * 60 * 1000;
const dataDir = process.env.DATA_DIR || '/data';
const databaseName = 'revuwr.sqlite';
const archiveName = /^revuwr-(\d{4}-\d{2}-\d{2})\.zip$/;

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} to enable backups`);
  return value;
}

const bucket = required('BACKUP_S3_BUCKET');
const prefix = (process.env.BACKUP_S3_PREFIX || 'revuwr/sqlite').replace(/^\/+|\/+$/g, '') + '/';
if (prefix === '/') throw new Error('BACKUP_S3_PREFIX must identify a folder for backup archives');
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS || '30');
if (!Number.isSafeInteger(retentionDays) || retentionDays < 1) {
  throw new Error('BACKUP_RETENTION_DAYS must be a positive integer');
}

const endpoint = process.env.BACKUP_S3_ENDPOINT || undefined;
const s3 = new S3Client({
  region: process.env.BACKUP_S3_REGION || 'us-east-1',
  endpoint,
  forcePathStyle: Boolean(endpoint),
  credentials: {
    accessKeyId: required('BACKUP_S3_ACCESS_KEY_ID'),
    secretAccessKey: required('BACKUP_S3_SECRET_ACCESS_KEY'),
    sessionToken: process.env.BACKUP_S3_SESSION_TOKEN || undefined
  },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  requestHandler: {
    connectionTimeout: 10_000,
    requestTimeout: 120_000,
    throwOnRequestTimeout: true
  }
});

async function createArchive(directory, archive) {
  const snapshot = join(directory, databaseName);
  const source = new Database(join(dataDir, databaseName), { readonly: true, timeout: 5000 });
  try {
    source.prepare('VACUUM INTO ?').run(snapshot);
  } finally {
    source.close();
  }

  const copy = new Database(snapshot, { readonly: true });
  let files;
  try {
    if (copy.pragma('quick_check', { simple: true }) !== 'ok') {
      throw new Error('SQLite backup integrity check failed');
    }
    files = copy.prepare('SELECT id, size FROM stored_files').all();
  } finally {
    copy.close();
  }

  // Upload IDs are immutable. If an upload is deleted after the snapshot, fail
  // this attempt so the next run can take a new snapshot instead of omitting it.
  const uploads = files.map(({ id, size }) => {
    if (!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(id)) throw new Error('Invalid stored file ID');
    const path = join(dataDir, 'uploads', id);
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.size !== size) throw new Error('Stored file is invalid');
    return { id, path };
  });

  const zip = new ZipFile();
  zip.on('error', (error) => zip.outputStream.destroy(error));
  zip.addFile(snapshot, databaseName, { compressionLevel: 3 });
  zip.addEmptyDirectory('uploads/');
  for (const { id, path } of uploads) zip.addFile(path, `uploads/${id}`, { compressionLevel: 3 });
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(archive, { mode: 0o600 }));
}

async function pruneBackups(today) {
  const cutoff = Date.parse(today) - (retentionDays - 1) * day;
  const expired = [];
  for await (const page of paginateListObjectsV2(
    { client: s3 },
    { Bucket: bucket, Prefix: prefix }
  )) {
    for (const { Key } of page.Contents || []) {
      if (!Key?.startsWith(prefix)) continue;
      const date = archiveName.exec(Key.slice(prefix.length))?.[1];
      if (!date) continue;
      const time = Date.parse(date);
      if (time < cutoff && new Date(time).toISOString().slice(0, 10) === date) expired.push(Key);
    }
  }
  for (const Key of expired) await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key }));
  return expired.length;
}

async function backup() {
  const today = new Date().toISOString().slice(0, 10);
  const key = `${prefix}revuwr-${today}.zip`;
  const directory = await mkdtemp(join(tmpdir(), 'revuwr-backup-'));
  try {
    const archive = join(directory, 'backup.zip');
    await createArchive(directory, archive);
    await new Upload({
      client: s3,
      params: {
        Bucket: bucket,
        Key: key,
        Body: createReadStream(archive),
        ContentType: 'application/zip'
      },
      queueSize: 1,
      partSize: 8 * 1024 * 1024
    }).done();
    console.log(`Uploaded ${key}`);
    const deleted = await pruneBackups(today);
    console.log(`Backup complete, removed ${deleted} expired archive(s)`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

const once = process.argv.includes('--once');
do {
  try {
    const started = Date.now();
    await backup();
    const nextMidnight = started - (started % day) + day;
    if (!once) await delay(Math.max(0, nextMidnight - Date.now()));
  } catch (error) {
    console.error('Backup failed', {
      type: error.name,
      code: error.code,
      status: error.$metadata?.httpStatusCode
    });
    if (once) process.exitCode = 1;
    else await delay(retryDelay);
  }
} while (!once);
s3.destroy();
