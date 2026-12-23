import { dev } from '$app/env';
import { PUBLIC_ACME } from '$app/env/public';
import { base } from '$lib/base-path';
import { generateGuestLinkEmail } from '$lib/emails/guest-link';
import { m } from '$lib/paraglide/messages';
import { getLocale } from '$lib/paraglide/runtime';
import { createApplication, eventIsOpen } from '$lib/server/create-application';
import { DataError, getRecord, listRecords } from '@repo/db';
import { reserveGuestLink, startSession } from '@repo/db/auth';
import {
	createGuestLink,
	findGuest,
	findPendingGuest,
	guestLinkIsValid,
	redeemGuestLink,
	type GuestDetails
} from '@repo/db/guests';
import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';

const line = (max: number) =>
	z
		.string()
		.trim()
		.min(1)
		.max(max)
		.regex(/^[^\p{Cc}]*$/u);
const email = z.string().trim().max(254).pipe(z.email());
const request = z.object({
	name: line(100),
	email,
	phone: line(30).regex(/^[+\d][\d\s()#\-]{5,}$/),
	unit: line(150),
	course: line(200)
});

function readEvent(id: string) {
	try {
		return getRecord('events', id);
	} catch (err) {
		if (err instanceof DataError) error(err.status, err.message);
		throw err;
	}
}

const eventUrl = (origin: string, id: string) => `${origin}${base}/create/${id}/guest`;

export const load: PageServerLoad = ({ params, url, setHeaders }) => {
	// The link in the address bar signs someone in, so keep it out of caches and referrers.
	setHeaders({ 'cache-control': 'no-store', 'referrer-policy': 'same-origin' });
	const event = readEvent(params.id);
	const token = url.searchParams.get('token');
	return {
		event: { id: event.id, name: event.name, description: event.guestDescription },
		canRequest: event.allowGuests && eventIsOpen(event),
		returning: url.searchParams.has('resend'),
		token: token && guestLinkIsValid(event.id, token) ? token : null,
		expired: !!token && !guestLinkIsValid(event.id, token)
	};
};

async function sendLink(
	{ locals, url, params }: RequestEvent<{ id: string }>,
	eventName: string,
	address: string,
	details?: GuestDetails
) {
	const page = eventUrl(url.origin, params.id);
	const link = page + '?token=' + createGuestLink(params.id, address, details);
	if (!locals.rs) {
		// Local development has no mail server, so the page shows the link instead.
		if (dev) return { sent: address, devLink: link };
		return fail(503, { message: m.guest_mail_failed() });
	}
	const { subject, html } = generateGuestLinkEmail(
		eventName,
		link,
		page + '?resend',
		getLocale() === 'zh' ? 'zh' : 'en'
	);
	try {
		const result = await locals.rs.emails.send({
			from: `${PUBLIC_ACME} <notification@mail.nthumods.com>`,
			to: [address],
			subject,
			html
		});
		if (result.error) throw result.error;
	} catch (err) {
		console.error('Guest link email failed', { event: params.id, error: err });
		return fail(502, { message: m.guest_mail_failed() });
	}
	return { sent: address };
}

const limited = (address: string, client: string) => {
	const seconds = reserveGuestLink(address, client);
	return seconds
		? fail(429, { message: m.guest_too_many({ minutes: Math.ceil(seconds / 60) }) })
		: undefined;
};

export const actions: Actions = {
	async request(event) {
		const input = Object.fromEntries(await event.request.formData());
		const parsed = request.safeParse(input);
		if (!parsed.success) {
			return fail(400, {
				message: m.guest_check_fields(),
				invalid: parsed.error.issues.map((issue) => String(issue.path[0]))
			});
		}
		const target = readEvent(event.params.id);
		if (!target.allowGuests || !eventIsOpen(target)) {
			return fail(400, { message: m.error_event_not_open() });
		}
		const { email: address, ...details } = parsed.data;
		return (
			limited(address, event.getClientAddress()) ??
			(await sendLink(event, target.name, address, {
				...details,
				language: getLocale() === 'zh' ? 'zh' : 'en'
			}))
		);
	},

	async resend(event) {
		const parsed = email.safeParse((await event.request.formData()).get('email'));
		if (!parsed.success) {
			return fail(400, { message: m.guest_check_fields(), invalid: ['email'] });
		}
		const target = readEvent(event.params.id);
		const blocked = limited(parsed.data, event.getClientAddress());
		if (blocked) return blocked;
		// The account is created when a link is first used. If the first link expired unopened, send
		// another one with the same details, as long as new guests can still apply.
		const guest = findGuest(target.id, parsed.data);
		const pending =
			!guest && target.allowGuests && eventIsOpen(target)
				? findPendingGuest(target.id, parsed.data)
				: null;
		// Give the same answer either way, so this cannot reveal who has applied.
		if (!guest && !pending) return { sent: parsed.data, resent: true };
		const result = await sendLink(event, target.name, parsed.data, pending ?? undefined);
		return 'sent' in result ? { ...result, resent: true } : result;
	},

	// Opening the emailed link only shows a button. Mail scanners follow links, and a link that
	// signed in on its own would be used up before the applicant clicked it.
	async enter({ request, params, cookies, url }) {
		const target = readEvent(params.id);
		const token = (await request.formData()).get('token');
		const user = typeof token === 'string' ? redeemGuestLink(target.id, token) : undefined;
		if (!user) return fail(410, { message: m.guest_link_expired(), expired: true });
		startSession(cookies, 'applicant', user.id, url.protocol === 'https:');

		const applications = listRecords('applications', {
			where: { responder: user.id, event: target.id, excludeStatus: 'trashed' }
		});
		const editable = applications.find((application) =>
			['draft', 'editsRequested'].includes(application.status)
		);
		if (editable) redirect(303, base + '/application/' + editable.id);
		if (!applications.length) {
			if (Array.isArray(target.terms) && target.terms.length) {
				redirect(303, base + '/create/' + target.id + '?apply');
			}
			const created = createApplication(target.id, user);
			if ('id' in created) redirect(303, base + '/application/' + created.id);
		}
		redirect(303, base + '/create/' + target.id);
	}
};
