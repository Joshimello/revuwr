import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ MAIL_ENABLED: 'true', RS_API_KEY: 'test-key' }));
const read = vi.hoisted(() => vi.fn());
vi.mock('$app/env/private', () => env);
vi.mock('$app/env/public', () => ({ PUBLIC_PLATFORM_URL: 'https://platform.test' }));
vi.mock('@repo/db', () => ({ getRecord: read }));

import { mailGuestDecisions } from './guest-mail';

const application = (responder: object) => ({
	serial: 7,
	expand: {
		event: { id: 'event-1', name: 'Grant <2>', responsePrefix: '1152' },
		responder: {
			name: '<b>陳</b>',
			email: 'guest@example.test',
			language: 'zh',
			guestEvent: 'event-1',
			disableNotify: false,
			...responder
		}
	}
});

describe('guest decision emails', () => {
	const send = vi.fn();
	const sent = () => JSON.parse(send.mock.calls[0][1].body);

	beforeEach(() => {
		env.MAIL_ENABLED = 'true';
		send.mockReset().mockResolvedValue({ ok: true });
		vi.stubGlobal('fetch', send);
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('links guests back to the page that sends them a new sign-in link', async () => {
		read.mockReturnValue(application({}));
		await mailGuestDecisions(['a'], 'editsRequested');
		expect(sent()).toHaveLength(1);
		expect(sent()[0].to).toEqual(['guest@example.test']);
		expect(sent()[0].html).toContain('https://platform.test/create/event-1/guest?resend');
		expect(sent()[0].html).toContain('&lt;b&gt;陳&lt;/b&gt;');
		expect(sent()[0].html).not.toContain('<b>陳');
	});

	it('includes the approval number', async () => {
		read.mockReturnValue(application({ language: 'en' }));
		await mailGuestDecisions(['a'], 'approved');
		expect(sent()[0].subject).toContain('Application approved');
		expect(sent()[0].html).toContain('1152007');
	});

	it('leaves school accounts and opted-out guests alone', async () => {
		read
			.mockReturnValueOnce(application({ guestEvent: null }))
			.mockReturnValueOnce(application({ disableNotify: true }));
		await mailGuestDecisions(['a', 'b'], 'rejected');
		expect(send).not.toHaveBeenCalled();
	});

	it('does not throw when email is off or fails, because the decision is already saved', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		read.mockReturnValue(application({}));
		env.MAIL_ENABLED = 'false';
		await mailGuestDecisions(['a'], 'approved');
		expect(send).not.toHaveBeenCalled();
		env.MAIL_ENABLED = 'true';
		send.mockResolvedValue({ ok: false, status: 500 });
		await mailGuestDecisions(['a'], 'approved');
		expect(logged).toHaveBeenCalledOnce();
	});
});
