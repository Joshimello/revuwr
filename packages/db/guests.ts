import { createHash } from 'node:crypto';
import { and, desc, eq, gt, isNotNull, lte, sql } from 'drizzle-orm';
import {
  db,
  getRecord,
  listRecords,
  randomToken,
  saveRecord,
  schema,
  transaction
} from './records';
import type { GuestDetails } from './schema';

export type { GuestDetails };

const linkTtl = 24 * 60 * 60 * 1000;
// Expired links stop working but keep their details, so a first-time applicant can get a new one.
const detailsTtl = 30 * 24 * 60 * 60 * 1000;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function findGuest(event: string, email: string) {
  return db()
    .select()
    .from(schema.users)
    .where(
      and(
        eq(schema.users.guestEvent, event),
        sql`lower(${schema.users.email}) = ${normalizeEmail(email)}`
      )
    )
    .get();
}

/** The details from the latest link that this address requested but never opened. */
export function findPendingGuest(event: string, email: string) {
  return db()
    .select({ details: schema.guestLinks.details })
    .from(schema.guestLinks)
    .where(
      and(
        eq(schema.guestLinks.event, event),
        eq(schema.guestLinks.email, normalizeEmail(email)),
        isNotNull(schema.guestLinks.details),
        gt(schema.guestLinks.expires, Date.now() - detailsTtl)
      )
    )
    .orderBy(desc(schema.guestLinks.expires))
    .get()?.details;
}

/** Creates a one-time link. Without details, it can only reopen an existing guest account. */
export function createGuestLink(event: string, email: string, details?: GuestDetails) {
  const token = randomToken();
  const now = Date.now();
  db()
    .delete(schema.guestLinks)
    .where(lte(schema.guestLinks.expires, now - detailsTtl))
    .run();
  db()
    .insert(schema.guestLinks)
    .values({
      id: hash(token),
      event,
      email: normalizeEmail(email),
      details,
      expires: now + linkTtl
    })
    .run();
  return token;
}

export function guestLinkIsValid(event: string, token: string) {
  return !!activeLink(event, token);
}

function activeLink(event: string, token: string) {
  return db()
    .select()
    .from(schema.guestLinks)
    .where(
      and(
        eq(schema.guestLinks.id, hash(token)),
        eq(schema.guestLinks.event, event),
        gt(schema.guestLinks.expires, Date.now())
      )
    )
    .get();
}

/** Uses up a link and returns its guest account, creating the account on the first visit. */
export function redeemGuestLink(event: string, token: string) {
  return transaction(() => {
    const link = activeLink(event, token);
    if (!link) return;
    db().delete(schema.guestLinks).where(eq(schema.guestLinks.id, link.id)).run();

    const existing = findGuest(event, link.email);
    if (!link.details) return existing && getRecord('users', existing.id);

    // Reviewers check these details, so they cannot change after an application is submitted.
    if (
      existing &&
      listRecords('applications', { where: { responder: existing.id } }).some(
        (application) => application.status !== 'draft'
      )
    )
      return getRecord('users', existing.id);

    const { name, phone, unit, course, language } = link.details;
    return saveRecord(
      'users',
      {
        name,
        phone,
        language,
        guestUnit: unit,
        guestCourse: course,
        ...(!existing && {
          // A placeholder: usernames are unique, and guests have no school ID.
          username:
            'guest-' +
            randomToken()
              .replace(/[^A-Za-z0-9]/g, '')
              .slice(0, 10)
              .toLowerCase(),
          email: link.email,
          occupation: 'teacher',
          init: true,
          guestEvent: event
        })
      },
      existing?.id
    );
  });
}
