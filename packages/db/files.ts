import { mkdirSync, openAsBlob, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { dataDir } from './connection';
import { DataError, db, getRecord, randomToken, schema, transaction } from './records';

type Group = typeof schema.fileGroups.$inferInsert;
const directory = resolve(dataDir, 'uploads');

function fileId(name: string) {
  const dot = name.lastIndexOf('.');
  const base =
    (dot > 0 ? name.slice(0, dot) : name).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) || 'file';
  const extension =
    dot > 0
      ? name
          .slice(dot)
          .replace(/[^a-zA-Z0-9.]/g, '')
          .slice(0, 12)
      : '';
  return base + '_' + randomToken().slice(0, 16) + extension;
}

export async function stageFiles(files: File[], kind: Group['kind']) {
  const image = kind === 'avatar' || kind === 'event';
  if (!files.length || files.length > (image ? 1 : 99))
    throw new DataError(400, 'Invalid number of files');
  const staged = [];
  for (const file of files) {
    if (!(file instanceof File) || !file.size || file.size > (image ? 5 : 25) * 1024 * 1024) {
      throw new DataError(400, 'Invalid file size');
    }
    if (
      image &&
      !['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'].includes(file.type)
    ) {
      throw new DataError(400, 'Unsupported image type');
    }
    staged.push({
      id: fileId(file.name),
      name: file.name.replace(/[\r\n]/g, ''),
      contentType: file.type || 'application/octet-stream',
      size: file.size,
      shareToken: image ? null : randomToken(),
      bytes: new Uint8Array(await file.arrayBuffer())
    });
  }
  return staged;
}

export function commitFiles<T>(staged: Awaited<ReturnType<typeof stageFiles>>, work: () => T) {
  mkdirSync(directory, { recursive: true });
  const paths: string[] = [];
  try {
    for (const file of staged) {
      const path = resolve(directory, file.id);
      writeFileSync(path, file.bytes, { flag: 'wx', mode: 0o600 });
      paths.push(path);
    }
    return transaction(work);
  } catch (err) {
    for (const path of paths) rmSync(path, { force: true });
    throw err;
  }
}

export function addFileGroup(group: Group, staged: Awaited<ReturnType<typeof stageFiles>>) {
  const { id } = db()
    .insert(schema.fileGroups)
    .values(group)
    .returning({ id: schema.fileGroups.id })
    .get();
  for (const { bytes, ...file } of staged)
    db()
      .insert(schema.storedFiles)
      .values({ ...file, group: id })
      .run();
  return getRecord('files', id);
}

export function findFile(group: string, id: string) {
  return fileQuery()
    .where(and(eq(schema.storedFiles.id, id), eq(schema.fileGroups.id, group)))
    .get();
}

export function findFileById(id: string) {
  return fileQuery().where(eq(schema.storedFiles.id, id)).get();
}

export function findSharedFile(token: string) {
  return fileQuery().where(eq(schema.storedFiles.shareToken, token)).get();
}

function fileQuery() {
  return db()
    .select({ file: schema.storedFiles, group: schema.fileGroups })
    .from(schema.storedFiles)
    .innerJoin(schema.fileGroups, eq(schema.fileGroups.id, schema.storedFiles.group));
}

export function removeFile(id: string) {
  db().delete(schema.storedFiles).where(eq(schema.storedFiles.id, id)).run();
}

export function deleteFileBytes(id: string) {
  rmSync(resolve(directory, id), { force: true });
}

export async function download(entry: ReturnType<typeof findFile>, inline = false) {
  if (!entry) return new Response('File not found', { status: 404 });
  let body: Blob;
  try {
    body = await openAsBlob(resolve(directory, entry.file.id));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ERR_INVALID_ARG_VALUE')
      return new Response('File not found', { status: 404 });
    throw error;
  }
  const name = encodeURIComponent(entry.file.name).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16)
  );
  return new Response(body, {
    headers: {
      'content-type': inline ? entry.file.contentType : 'application/octet-stream',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${name}`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer'
    }
  });
}
