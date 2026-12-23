import { MAIL_ENABLED, RS_API_KEY } from '$app/env/private';
import { PUBLIC_PLATFORM_URL } from '$app/env/public';
import { getRecord } from '@repo/db';
import type { ApplicationsResponse, EventsResponse, UsersResponse } from '@repo/db/types';

type GuestApplication = ApplicationsResponse<{ event: EventsResponse; responder: UsersResponse }>;
export type Decision = 'approved' | 'editsRequested' | 'rejected';

const escapeHtml = (value: string): string =>
	value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');

const copy = {
	zh: {
		greeting: (name: string) => `${name} 您好：`,
		approved: { subject: '申請已核准', body: '您的申請已核准。' },
		editsRequested: {
			subject: '申請需要修改',
			body: '您的申請需要修改。請點選下方按鈕，輸入您申請時使用的 Email，我們會寄送連結，讓您修改後重新提交。'
		},
		rejected: { subject: '申請未通過', body: '很遺憾，您的申請未通過。' },
		serial: '核准編號：',
		button: '取得申請連結',
		footer: '此信為系統自動寄出，請勿直接回覆。如有疑問，請聯絡主辦單位。'
	},
	en: {
		greeting: (name: string) => `Hello ${name},`,
		approved: { subject: 'Application approved', body: 'Your application has been approved.' },
		editsRequested: {
			subject: 'Changes needed on your application',
			body: 'Your application needs changes. Use the button below and enter the email you applied with. We will send you a link to make the changes and submit again.'
		},
		rejected: { subject: 'Application not approved', body: 'Your application was not approved.' },
		serial: 'Approval number: ',
		button: 'Get my application link',
		footer: 'This is an automated message. Please contact the organizers with any questions.'
	}
};

export function decisionEmail(application: GuestApplication, decision: Decision) {
	const { event, responder } = application.expand;
	const text = copy[responder.language === 'en' ? 'en' : 'zh'];
	const serial = `${event.responsePrefix}${String(application.serial).padStart(3, '0')}`;
	const returnUrl = `${PUBLIC_PLATFORM_URL}/create/${event.id}/guest?resend`;
	return {
		from: 'NTHU CTLD <notification@mail.nthumods.com>',
		to: [responder.email],
		subject: `${text[decision].subject} - ${event.name}`,
		html: `<!DOCTYPE html>
<html lang="${responder.language === 'en' ? 'en' : 'zh-Hant'}">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang TC', 'Microsoft JhengHei', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
	<h1 style="font-size: 20px;">${escapeHtml(event.name)}</h1>
	<p>${escapeHtml(text.greeting(responder.name))}</p>
	<p>${text[decision].body}</p>
	${decision === 'approved' ? `<p>${text.serial}<strong>${escapeHtml(serial)}</strong></p>` : ''}
	${decision === 'editsRequested' ? `<p style="margin: 28px 0;"><a href="${escapeHtml(returnUrl)}" style="display: inline-block; background: #18181b; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 600;">${text.button}</a></p>` : ''}
	<p style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e5e5; color: #666; font-size: 13px;">${text.footer}</p>
</body>
</html>`
	};
}

/**
 * Emails guests about a decision, since they rarely see notifications inside the site.
 * The decision is already saved, so a mail failure is logged rather than reported as an error.
 */
export async function mailGuestDecisions(applicationIds: string[], decision: Decision) {
	const emails = applicationIds
		.map((id) => getRecord<GuestApplication>('applications', id, { include: 'event,responder' }))
		.filter(({ expand: { responder } }) => responder.guestEvent && !responder.disableNotify)
		.map((application) => decisionEmail(application, decision));
	if (!emails.length) return;
	if (MAIL_ENABLED !== 'true' || !RS_API_KEY) {
		console.warn('Guest decision emails skipped because email is off', { count: emails.length });
		return;
	}
	for (let start = 0; start < emails.length; start += 100) {
		try {
			const response = await fetch('https://api.resend.com/emails/batch', {
				method: 'POST',
				headers: { authorization: `Bearer ${RS_API_KEY}`, 'content-type': 'application/json' },
				body: JSON.stringify(emails.slice(start, start + 100)),
				signal: AbortSignal.timeout(10_000)
			});
			if (!response.ok) throw new Error(`Resend returned ${response.status}`);
		} catch (error) {
			console.error('Guest decision email failed', { applicationIds, error });
		}
	}
}
