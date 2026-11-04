import { and, desc, eq, inArray, ne, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { db } from './connection';
import * as schema from './schema';
import type {
  AnswersResponse,
  ApplicationsResponse,
  CollegesResponse,
  EventsResponse,
  FilesResponse,
  NotificationsResponse,
  QuestionsResponse,
  ReviewsResponse,
  UsersResponse
} from './types';

type Records = {
  answers: AnswersResponse;
  applications: ApplicationsResponse;
  colleges: CollegesResponse;
  events: EventsResponse;
  files: FilesResponse;
  notifications: NotificationsResponse;
  questions: QuestionsResponse;
  reviews: ReviewsResponse;
  users: UsersResponse;
};
export type Resource = keyof Records;
export type RecordFor<R extends Resource> = Records[R];
export type Query = {
  where?: {
    id?: string;
    ids?: string[];
    event?: string;
    responder?: string;
    target?: string;
    question?: string;
    status?: string;
    excludeStatus?: string;
    reviewEvent?: string;
  };
  include?: string;
  sort?: '-created';
};
type Row = Record<string, any>;
const tables = {
  answers: schema.answers,
  applications: schema.applications,
  colleges: schema.colleges,
  events: schema.events,
  notifications: schema.notifications,
  questions: schema.questions,
  reviews: schema.reviews,
  users: schema.users,
  files: schema.fileGroups
};

export const transaction = <T>(work: () => T) => db().transaction(work, { behavior: 'immediate' });

export class DataError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

const links = {
  eventQuestions: schema.eventQuestions,
  questionConditions: schema.questionConditions,
  reviewApplications: schema.reviewApplications,
  reviewQuestions: schema.reviewQuestions
};
type Link = keyof typeof links;

function linked(link: Link, id: string) {
  const table = links[link];
  return db()
    .select({ id: table.child })
    .from(table)
    .where(eq(table.parent, id))
    .orderBy(table.position)
    .all()
    .map((row) => row.id);
}

function replaceLinks(link: Link, id: string, ids: string[]) {
  const table = links[link];
  db().delete(table).where(eq(table.parent, id)).run();
  for (const [position, child] of [...new Set(ids)].entries()) {
    db().insert(table).values({ parent: id, child, position }).run();
  }
}

function childIds(
  table: typeof schema.answers | typeof schema.applications,
  column: SQLiteColumn,
  id: string
) {
  return db()
    .select({ id: table.id })
    .from(table)
    .where(eq(column, id))
    .orderBy(table.created, sql`rowid`)
    .all()
    .map((row) => row.id);
}

function toRecord(resource: Resource, row: Row, include = ''): Row {
  const result: Row = { ...row, collectionId: resource };
  delete result.passwordHash;
  delete result.nthuId;
  const relations: Record<string, [Resource, string | string[]]> = {};
  if (resource === 'events') {
    result.questions = linked('eventQuestions', row.id);
    result.reprQuestion = row.reprQuestion ?? '';
    relations.questions = ['questions', result.questions];
  }
  if (resource === 'questions') {
    result.conditionquestion = linked('questionConditions', row.id);
    relations.conditionquestion = ['questions', result.conditionquestion];
  }
  if (resource === 'applications') {
    result.response = childIds(schema.answers, schema.answers.application, row.id);
    relations.event = ['events', row.event];
    relations.responder = ['users', row.responder];
    relations.response = ['answers', result.response];
  }
  if (resource === 'answers') relations.question = ['questions', row.question];
  if (resource === 'users') {
    result.applications = childIds(schema.applications, schema.applications.responder, row.id);
    relations.applications = ['applications', result.applications];
  }
  if (resource === 'reviews') {
    result.review = row.review ?? {};
    result.applications = linked('reviewApplications', row.id);
    result.questions = linked('reviewQuestions', row.id);
    relations.applications = ['applications', result.applications];
    relations.questions = ['questions', result.questions];
  }
  if (resource === 'files') {
    result.file = db()
      .select({ id: schema.storedFiles.id })
      .from(schema.storedFiles)
      .where(eq(schema.storedFiles.group, row.id))
      .all()
      .map((file) => file.id);
    result.user = row.owner ?? '';
  }
  if (include) {
    result.expand = {};
    for (const [name, [target, ids]] of Object.entries(relations)) {
      const paths = include.split(',').map((path) => path.trim());
      const children = paths
        .filter((path) => path.startsWith(name + '.'))
        .map((path) => path.slice(name.length + 1));
      if (!paths.includes(name) && !children.length) continue;
      const childInclude = children.join(',');
      result.expand[name] = Array.isArray(ids)
        ? getRows(target, { ids })
            .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
            .map((item) => toRecord(target, item, childInclude))
        : getRows(target, { id: ids }).map((item) => toRecord(target, item, childInclude))[0];
    }
  }
  return result;
}

function getRows(resource: Resource, where: Query['where'] = {}, sort?: Query['sort']): Row[] {
  const table = tables[resource];
  const columns = table as unknown as Record<string, SQLiteColumn>;
  const clauses: SQL[] = [];
  for (const [key, value] of Object.entries(where)) {
    if (value === undefined) continue;
    if (key === 'ids' && Array.isArray(value)) clauses.push(inArray(table.id, value));
    else if (key === 'excludeStatus' && columns.status) clauses.push(ne(columns.status, value));
    else if (key === 'reviewEvent' && resource === 'reviews') {
      clauses.push(sql`exists (select 1 from ${schema.reviewApplications}
				join ${schema.applications} on ${schema.reviewApplications.child} = ${schema.applications.id}
				where ${schema.reviewApplications.parent} = ${table.id} and ${schema.applications.event} = ${value})`);
    } else if (
      ['id', 'event', 'responder', 'target', 'question', 'status'].includes(key) &&
      columns[key] &&
      typeof value === 'string'
    ) {
      clauses.push(eq(columns[key], value));
    } else throw new DataError(400, 'Invalid query field');
  }
  return db()
    .select()
    .from(table)
    .where(and(...clauses))
    .orderBy(...(sort === '-created' && columns.created ? [desc(columns.created)] : []))
    .all();
}

export function listRecords<T = never, R extends Resource = Resource>(
  resource: R,
  query: Query = {}
): ([T] extends [never] ? Records[R] : T)[] {
  return getRows(resource, query.where, query.sort).map((row) =>
    toRecord(resource, row, query.include)
  ) as never;
}

export function getRecord<T = never, R extends Resource = Resource>(
  resource: R,
  id: string,
  query: Query = {}
): [T] extends [never] ? Records[R] : T {
  const row = getRows(resource, { ...query.where, id })[0];
  if (!row) throw new DataError(404, 'Record not found');
  return toRecord(resource, row, query.include) as never;
}

const relationFields: Partial<Record<Resource, Record<string, Link>>> = {
  events: { questions: 'eventQuestions' },
  questions: { conditionquestion: 'questionConditions' },
  reviews: { questions: 'reviewQuestions', applications: 'reviewApplications' }
};

export function saveRecord<R extends Exclude<Resource, 'files'>>(
  resource: R,
  input: Row,
  id?: string
): Records[R] {
  const table = tables[resource];
  const values: Row = {};
  for (const [key, value] of Object.entries(input)) {
    if (
      key !== 'id' &&
      key !== 'created' &&
      key !== 'updated' &&
      key in table &&
      value !== undefined
    ) {
      values[key] = value instanceof Date ? value.toISOString() : value;
    }
  }
  if (
    resource === 'users' &&
    'verifiedAffiliation' in values &&
    ![null, 'student', 'teacher'].includes(values.verifiedAffiliation)
  ) {
    throw new DataError(400, 'Invalid verified affiliation');
  }
  if (resource === 'events' && values.reprQuestion === '') values.reprQuestion = null;
  if ('updated' in table) values.updated = new Date().toISOString();

  if (id) {
    if (!getRows(resource, { id }).length) throw new DataError(404, 'Record not found');
    if (Object.keys(values).length) db().update(table).set(values).where(eq(table.id, id)).run();
  } else {
    id = db()
      .insert(table)
      .values(values as never)
      .returning({ id: table.id })
      .get().id;
  }
  for (const [key, link] of Object.entries(
    relationFields[resource] || ({} as Record<string, Link>)
  )) {
    if (Array.isArray(input[key])) replaceLinks(link, id, input[key]);
  }
  return getRecord(resource, id) as Records[R];
}

export function deleteRecord(resource: Resource, id: string) {
  const table = tables[resource];
  db().delete(table).where(eq(table.id, id)).run();
}

export const randomToken = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
export { db, schema };
