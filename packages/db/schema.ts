import { sql } from 'drizzle-orm';
import {
  integer,
  real,
  sqliteTable,
  text,
  primaryKey,
  index,
  uniqueIndex
} from 'drizzle-orm/sqlite-core';

export type GuestDetails = {
  name: string;
  phone: string;
  unit: string;
  course: string;
  language: 'en' | 'zh';
};

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const timestamp = () =>
  text()
    .notNull()
    .$defaultFn(() => new Date().toISOString());

export const events = sqliteTable('events', {
  id: id(),
  status: text({ enum: ['active', 'archived'] })
    .notNull()
    .default('active'),
  name: text().notNull().default(''),
  description: text().notNull().default(''),
  moreInfo: text().notNull().default(''),
  startDate: text().notNull().default(''),
  endDate: text().notNull().default(''),
  beforeStartDate: text({ enum: ['disallow', 'allow'] })
    .notNull()
    .default('disallow'),
  afterStartDate: text({ enum: ['disallow', 'allow'] })
    .notNull()
    .default('disallow'),
  responseLimit: real().notNull().default(0),
  responsePrefix: text().notNull().default(''),
  approvedCount: real().notNull().default(0),
  terms: text({ mode: 'json' }).$type<unknown>(),
  canWithdraw: integer({ mode: 'boolean' }).notNull().default(false),
  created: timestamp(),
  updated: timestamp(),
  image: text().notNull().default(''),
  allowGuests: integer({ mode: 'boolean' }).notNull().default(false),
  guestTitle: text().notNull().default(''),
  guestDescription: text().notNull().default(''),
  reprQuestion: text().references(() => questions.id, { onDelete: 'set null' })
});

export const questions = sqliteTable('questions', {
  id: id(),
  type: text().notNull().default(''),
  title: text().notNull().default(''),
  description: text().notNull().default(''),
  required: integer({ mode: 'boolean' }).notNull().default(false),
  options: text({ mode: 'json' }).$type<unknown>(),
  page: real().notNull().default(0),
  count: real().notNull().default(0),
  conditionanswer: text({ mode: 'json' }).$type<unknown>(),
  conditional: integer({ mode: 'boolean' }).notNull().default(false),
  created: timestamp(),
  updated: timestamp()
});

export const users = sqliteTable(
  'users',
  {
    id: id(),
    email: text().notNull().default(''),
    emailVisibility: integer({ mode: 'boolean' }).notNull().default(false),
    verified: integer({ mode: 'boolean' }).notNull().default(false),
    username: text().notNull().default(''),
    name: text().notNull().default(''),
    nameEn: text().notNull().default(''),
    phone: text().notNull().default(''),
    occupation: text({ enum: ['student', 'teacher'] })
      .notNull()
      .default('student'),
    department: text().notNull().default(''),
    dept: text().notNull().default(''),
    year: text().notNull().default(''),
    init: integer({ mode: 'boolean' }).notNull().default(false),
    language: text({ enum: ['en', 'zh'] })
      .notNull()
      .default('en'),
    disableNotify: integer({ mode: 'boolean' }).notNull().default(false),
    country: text().notNull().default(''),
    birthday: text().notNull().default(''),
    created: timestamp(),
    updated: timestamp(),
    avatar: text().notNull().default(''),
    nthuId: text().unique(),
    // Set only for applicants without a school account, who may apply to this one event.
    guestEvent: text().references(() => events.id, { onDelete: 'cascade' }),
    guestUnit: text().notNull().default(''),
    guestCourse: text().notNull().default('')
  },
  (t) => [
    uniqueIndex('users_username').on(sql`lower(${t.username})`),
    uniqueIndex('users_email')
      .on(sql`lower(${t.email})`)
      .where(sql`${t.email} != '' and ${t.guestEvent} is null`),
    uniqueIndex('users_guest_email')
      .on(t.guestEvent, sql`lower(${t.email})`)
      .where(sql`${t.guestEvent} is not null`)
  ]
);

export const applications = sqliteTable(
  'applications',
  {
    id: id(),
    event: text()
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    serial: real().notNull().default(0),
    status: text().notNull().default(''),
    comment: text().notNull().default(''),
    responder: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    adminNote: text().notNull().default(''),
    adminColor: text().notNull().default(''),
    submissionTime: text().notNull().default(''),
    created: timestamp(),
    updated: timestamp()
  },
  (t) => [
    index('applications_event_owner').on(t.event, t.responder),
    index('applications_owner').on(t.responder)
  ]
);

export const answers = sqliteTable(
  'answers',
  {
    id: id(),
    application: text()
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    question: text()
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    response: text({ mode: 'json' }).$type<unknown>(),
    status: text().notNull().default(''),
    comment: text().notNull().default(''),
    valid: integer({ mode: 'boolean' }).notNull().default(false),
    created: timestamp(),
    updated: timestamp()
  },
  (t) => [
    uniqueIndex('answers_application_question').on(t.application, t.question),
    index('answers_question').on(t.question)
  ]
);

export const colleges = sqliteTable('colleges', {
  id: id(),
  en: text().notNull().default(''),
  zh: text().notNull().default('')
});

export const notifications = sqliteTable(
  'notifications',
  {
    id: id(),
    application: text()
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    target: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    message: text().notNull().default(''),
    link: text().notNull().default(''),
    created: timestamp(),
    updated: timestamp()
  },
  (t) => [index('notifications_target').on(t.target)]
);

export const reviews = sqliteTable('reviews', {
  id: id(),
  shareResponder: integer({ mode: 'boolean' }).notNull().default(false),
  reviewerEmail: text().notNull().default(''),
  endDate: text().notNull().default(''),
  review: text({ mode: 'json' }).$type<unknown>(),
  status: text().notNull().default(''),
  created: timestamp(),
  updated: timestamp(),
  accessToken: text().notNull().unique()
});

export const eventQuestions = sqliteTable(
  'event_questions',
  {
    parent: text()
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    child: text()
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    position: integer().notNull()
  },
  (t) => [primaryKey({ columns: [t.parent, t.child] }), index('event_questions_child').on(t.child)]
);

export const questionConditions = sqliteTable(
  'question_conditions',
  {
    parent: text()
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    child: text()
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    position: integer().notNull()
  },
  (t) => [
    primaryKey({ columns: [t.parent, t.child] }),
    index('question_conditions_child').on(t.child)
  ]
);

export const reviewApplications = sqliteTable(
  'review_applications',
  {
    parent: text()
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    child: text()
      .notNull()
      .references(() => applications.id, { onDelete: 'cascade' }),
    position: integer().notNull()
  },
  (t) => [
    primaryKey({ columns: [t.parent, t.child] }),
    index('review_applications_child').on(t.child)
  ]
);

export const reviewQuestions = sqliteTable(
  'review_questions',
  {
    parent: text()
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    child: text()
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    position: integer().notNull()
  },
  (t) => [primaryKey({ columns: [t.parent, t.child] }), index('review_questions_child').on(t.child)]
);

export const admins = sqliteTable('admins', {
  id: id(),
  email: text().notNull().unique(),
  passwordHash: text().notNull()
});

export const adminLoginLimits = sqliteTable(
  'admin_login_limits',
  {
    key: text().primaryKey(),
    attempts: integer().notNull(),
    expires: integer().notNull()
  },
  (t) => [index('admin_login_limits_expires').on(t.expires)]
);

export const guestLinks = sqliteTable(
  'guest_links',
  {
    id: text().primaryKey(),
    event: text()
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    email: text().notNull(),
    details: text({ mode: 'json' }).$type<GuestDetails>(),
    expires: integer().notNull()
  },
  (t) => [index('guest_links_event').on(t.event), index('guest_links_expires').on(t.expires)]
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text().primaryKey(),
    kind: text({ enum: ['admin', 'applicant', 'reviewer'] }).notNull(),
    subject: text().notNull(),
    expires: integer().notNull()
  },
  (t) => [index('sessions_subject').on(t.kind, t.subject), index('sessions_expires').on(t.expires)]
);

export const fileGroups = sqliteTable('file_groups', {
  id: id(),
  owner: text().references(() => users.id, { onDelete: 'cascade' }),
  application: text().references(() => applications.id, { onDelete: 'cascade' }),
  review: text().references(() => reviews.id, { onDelete: 'cascade' }),
  event: text().references(() => events.id, { onDelete: 'cascade' }),
  kind: text({ enum: ['attachment', 'review', 'avatar', 'event'] }).notNull(),
  created: timestamp(),
  updated: timestamp()
});

export const storedFiles = sqliteTable(
  'stored_files',
  {
    id: id(),
    group: text()
      .notNull()
      .references(() => fileGroups.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    contentType: text().notNull(),
    size: integer().notNull(),
    shareToken: text().unique()
  },
  (t) => [index('stored_files_group').on(t.group)]
);
