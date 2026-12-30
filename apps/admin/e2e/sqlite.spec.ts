import { expect, test, type Cookie, type Page } from '@playwright/test';
import ExcelJS from 'exceljs';
import { createActivityPreset, createMemberPreset } from '@repo/form-schema';
import { adminOrigin, platformOrigin } from '../playwright.config';

async function adminWrite(page: Page, path: string, data: unknown, method = 'POST') {
	const response = await page.request.fetch(adminOrigin + '/api/data/' + path, {
		method,
		data,
		headers: { origin: adminOrigin }
	});
	expect(response.ok(), await response.text()).toBeTruthy();
	return response.json();
}

async function applicantLogin(page: Page, expectedPath: string | RegExp = '/') {
	const start = await page.request.get(platformOrigin + '/api/auth/signin', { maxRedirects: 0 });
	const callback = new URL(start.headers().location, platformOrigin);
	expect(callback.origin).toBe(platformOrigin);
	expect(callback.pathname).toBe('/api/auth/callback/local');
	await page.goto(callback.href);
	await expect(page).toHaveURL(
		typeof expectedPath === 'string' ? platformOrigin + expectedPath : expectedPath
	);
}

let adminCookies: Cookie[] | undefined;

// Reuses one session, because Admin limits how often an account can sign in.
async function adminLogin(page: Page) {
	if (adminCookies) {
		await page.context().addCookies(adminCookies);
		return;
	}
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');
	adminCookies = await page.context().cookies(adminOrigin);
}

test('Admin, applicants, and reviewers share the SQLite database', async ({ browser }) => {
	const adminContext = await browser.newContext({
		permissions: ['clipboard-read', 'clipboard-write']
	});
	const admin = await adminContext.newPage();
	await admin.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await admin.getByLabel('Email').fill('admin@example.test');
	await admin.getByLabel('Password').fill('revuwr-local-dev');
	await admin.locator('button[type=submit]').click();
	await expect(admin).toHaveURL(new RegExp(adminOrigin + '/(events)?$'));

	await admin.waitForLoadState('networkidle');
	await admin.getByRole('button', { name: 'Language' }).click();
	await admin.getByRole('menuitem', { name: 'zh-tw' }).click();
	await expect(admin).toHaveURL(adminOrigin + '/zh-tw/events');
	await expect(admin.locator('html')).toHaveAttribute('lang', 'zh-tw');
	await admin.waitForLoadState('networkidle');
	await admin.locator('nav a[href="/users"]').click();
	await expect(admin).toHaveURL(adminOrigin + '/zh-tw/users');
	await admin.waitForLoadState('networkidle');
	await admin.getByRole('button', { name: 'Language' }).click();
	await admin.getByRole('menuitem', { name: 'en' }).click();
	await expect(admin).toHaveURL(adminOrigin + '/users');

	const tag = Date.now().toString();
	await admin.goto(adminOrigin + '/events/new', { waitUntil: 'networkidle' });
	await admin.locator('#name').fill('SQLite smoke ' + tag);
	await expect(admin.getByText('Target Audience', { exact: true })).toHaveCount(0);
	await admin.getByRole('button', { name: 'Pick a date' }).click();
	await expect(admin.getByRole('grid').first()).toBeVisible();
	await admin.keyboard.press('Escape');
	await admin.getByRole('button', { name: 'Create Event', exact: true }).click();
	await expect(admin).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
	const eventId = new URL(admin.url()).pathname.split('/').at(-1)!;

	await admin.goto(adminOrigin + '/events/' + eventId + '/settings');
	await expect(admin.getByLabel('Name', { exact: true })).toHaveValue('SQLite smoke ' + tag);
	await expect(admin.getByText('Target Audience', { exact: true })).toHaveCount(0);

	const question = await adminWrite(admin, 'questions', {
		title: 'Portfolio',
		type: 'file',
		required: true,
		page: 1,
		count: 1,
		options: {}
	});
	await adminWrite(
		admin,
		'events/' + eventId,
		{ questions: [question.id] },
		'PATCH'
	);
	await admin.goto(adminOrigin + '/events/' + eventId + '/questions', { waitUntil: 'networkidle' });
	await admin.getByRole('button', { name: 'Edit' }).click();
	const titleEditor = admin.locator('.tiptap[contenteditable=true]').first();
	await expect(titleEditor).toHaveText('Portfolio');
	await titleEditor.fill('Portfolio attachment');
	await admin.getByRole('button', { name: 'Save' }).click();
	await expect(admin.getByText('Portfolio attachment', { exact: true })).toBeVisible();

	const otherUser = await adminWrite(admin, 'users', {
		username: 'other-' + tag,
		email: 'dev-applicant@example.test',
		init: true
	});
	const otherApplication = await adminWrite(admin, 'applications', {
		event: eventId,
		responder: otherUser.id,
		status: 'draft'
	});

	const applicant = await browser.newPage();
	await applicantLogin(applicant, '/onboard');
	const users = await admin.request.get(adminOrigin + '/api/data/users');
	expect(users.ok()).toBeTruthy();
	const accounts: { id: string; username: string; email: string }[] = await users.json();
	const applicantUser = accounts.find((account) => account.username === 'dev-applicant');
	expect(applicantUser?.email).toBe('');
	expect(accounts.find((account) => account.id === otherUser.id)?.email).toBe(otherUser.email);
	if (!applicantUser) throw new Error('NTHU sign-in did not create a separate applicant');
	const onboarding = await applicant.request.post(platformOrigin + '/onboard', {
		form: {
			language: 'en',
			phone: '0912345678',
			birthday: 'undefined',
			occupation: 'student',
			department: 'Computer Science'
		},
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect((await onboarding.json()).type).toBe('redirect');
	const onboardedUser = await admin.request.get(adminOrigin + '/api/data/users/' + applicantUser.id);
	expect(onboardedUser.ok()).toBeTruthy();
	expect((await onboardedUser.json()).birthday).toBe('');

	await adminWrite(admin, 'users/' + applicantUser.id, { birthday: 'undefined' }, 'PATCH');
	const settings = await applicant.goto(platformOrigin + '/settings');
	expect(settings?.status()).toBe(200);
	await expect(applicant.getByRole('heading', { name: 'Settings' })).toBeVisible();

	const createUrl = platformOrigin + '/create/' + eventId;
	const guest = await browser.newContext();
	const anonymousCreate = await guest.request.post(createUrl, {
		form: {},
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect((await anonymousCreate.json()).status).toBe(401);
	await guest.close();

	await applicant.goto(createUrl, { waitUntil: 'networkidle' });
	await applicant.getByRole('button', { name: /Apply now/ }).click();
	await expect(applicant).toHaveURL(/\/application\/[\w-]+$/);
	await applicant.waitForLoadState('networkidle');
	const applicationUrl = applicant.url();
	const applicationId = new URL(applicationUrl).pathname.split('/').at(-1)!;

	const allQuestions = applicant.getByRole('button', { name: 'All questions', exact: true });
	const questionPanel = applicant.getByRole('dialog', { name: 'All Questions', exact: true });
	await allQuestions.click();
	await expect(questionPanel.getByRole('button', { name: 'Portfolio attachment' })).toBeVisible();
	await questionPanel.getByRole('button', { name: 'Close' }).click();
	await applicant.reload({ waitUntil: 'networkidle' });
	await allQuestions.click();
	await questionPanel.getByRole('button', { name: 'Portfolio attachment' }).click();
	await expect(questionPanel).toBeHidden();
	await expect(applicant.locator('input[type=file]')).toBeAttached();

	const internalNote = 'PRIVATE_AUDIT_NOTE_' + tag;
	await adminWrite(admin, 'applications/' + applicationId, { adminNote: internalNote }, 'PATCH');
	for (const url of [platformOrigin + '/', createUrl, applicationUrl]) {
		const pageResponse = await applicant.request.get(url);
		expect(pageResponse.ok()).toBeTruthy();
		expect(await pageResponse.text()).not.toContain(internalNote);
	}
	const otherApplicationUrl = platformOrigin + '/application/' + otherApplication.id;
	expect((await applicant.request.get(otherApplicationUrl)).status()).toBe(403);
	const otherWrite = await applicant.request.post(otherApplicationUrl + '?/submit', {
		form: {},
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect((await otherWrite.json()).status).toBe(403);
	const other = await browser.newPage();

	await applicant.locator('input[type=file]').setInputFiles({
		name: 'portfolio.txt',
		mimeType: 'text/plain',
		buffer: Buffer.from('shared application attachment')
	});
	await expect(applicant.getByText(/portfolio_.*\.txt/)).toBeVisible();
	await applicant.getByRole('button', { name: 'Submit Application', exact: true }).click();
	await expect(applicant.getByText('Application submitted', { exact: true })).toBeVisible();
	await expect(applicant.getByText('Submitting application', { exact: false })).toHaveCount(0);
	await expect(applicant).toHaveURL(platformOrigin + '/');

	const assignment = await adminWrite(admin, 'reviews', {
		applications: [applicationId],
		questions: [question.id],
		reviewerEmail: 'reviewer@example.test',
		endDate: new Date(Date.now() + 86_400_000).toISOString(),
		status: 'draft',
		shareResponder: false
	});
	await admin.goto(adminOrigin + '/events/' + eventId + '/reviews');
	await admin.getByRole('button', { name: 'Copy review link' }).click({ timeout: 10_000 });
	const link = await admin.evaluate(() => navigator.clipboard.readText());
	expect(link).toBe(
		platformOrigin + '/review/' + assignment.id + '?token=' + assignment.accessToken
	);
	const reviewer = await browser.newPage();
	expect((await reviewer.request.get(platformOrigin + '/review/' + assignment.id)).status()).toBe(
		403
	);
	await reviewer.goto(link);
	await expect(reviewer.getByText('Hi, reviewer@example.test')).toBeVisible();
	await expect(reviewer.getByText('applicant-' + tag, { exact: false })).toHaveCount(0);

	const unauthorized = await reviewer.request.post(reviewer.url() + '?/review', {
		form: { applicationId: 'unassigned', action: 'approved' },
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect(unauthorized.status()).toBe(403);
	await adminWrite(admin, 'command/rotate-review', { id: assignment.id });
	expect((await reviewer.request.get(link)).status()).toBe(403);
	expect((await reviewer.request.get(reviewer.url())).status()).toBe(403);
	const updated = await (
		await admin.request.get(adminOrigin + '/api/data/reviews/' + assignment.id)
	).json();
	await reviewer.goto(
		platformOrigin + '/review/' + assignment.id + '?token=' + updated.accessToken,
		{ waitUntil: 'networkidle' }
	);
	await reviewer.getByRole('button', { name: 'Approve application' }).click();
	await reviewer
		.getByRole('dialog')
		.getByRole('button', { name: 'Approve Application', exact: true })
		.click();
	await expect(reviewer.getByRole('table').getByText('Unreviewed', { exact: true })).toHaveCount(0);
	await reviewer.getByRole('button', { name: 'Submit Reviews', exact: true }).first().click();
	await reviewer.getByRole('dialog').getByRole('button', { name: 'Submit Reviews' }).click();
	await expect(reviewer).toHaveURL(/\/review\/completed$/);

	const exportResponse = await admin.request.post(adminOrigin + '/api/exports/applications', {
		headers: { origin: adminOrigin },
		data: {
			eventId,
			applicationIds: [applicationId],
			format: 'xlsx',
			xlsxRepresentation: 'compact',
			locale: 'en',
			fields: { application: ['status'], applicant: [], questionIds: [question.id] }
		}
	});
	expect(exportResponse.ok()).toBeTruthy();
	const workbook = new ExcelJS.Workbook();
	await workbook.xlsx.load(
		(await exportResponse.body()) as unknown as Parameters<typeof workbook.xlsx.load>[0]
	);
	const links: string[] = [];
	workbook.eachSheet((sheet) =>
		sheet.eachRow((row) =>
			row.eachCell((cell) => {
				if (cell.hyperlink) links.push(cell.hyperlink);
			})
		)
	);
	expect(links).toHaveLength(1);
	const download = await other.request.get(links[0]);
	expect(await download.text()).toBe('shared application attachment');

	const expired = await adminWrite(admin, 'reviews', {
		applications: [applicationId],
		questions: [question.id],
		reviewerEmail: 'expired@example.test',
		endDate: new Date(Date.now() - 2 * 86_400_000).toISOString(),
		status: 'draft'
	});
	await reviewer.goto(platformOrigin + '/review/' + expired.id + '?token=' + expired.accessToken);
	await expect(reviewer).toHaveURL(/\/review\/completed$/);

	const approvals = await Promise.all(
		Array.from({ length: 2 }, () =>
			adminWrite(admin, 'command/decision', { ids: [applicationId], status: 'approved' })
		)
	);
	expect(approvals.map(([application]) => application.serial)).toEqual([1, 1]);
	const event = await (await admin.request.get(adminOrigin + '/api/data/events/' + eventId)).json();
	expect(event.approvedCount).toBe(1);

	const race = await adminWrite(admin, 'events', {
		name: 'Concurrency ' + tag,
		status: 'active',
		responseLimit: 1,
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString()
	});
	await adminWrite(admin, 'events/' + race.id, { questions: [question.id] }, 'PATCH');
	const submissions = await Promise.all(
		Array.from({ length: 2 }, () =>
			applicant.request.post(platformOrigin + '/create/' + race.id, {
				form: {},
				headers: { origin: platformOrigin, accept: 'application/json' }
			})
		)
	);
	const outcomes = await Promise.all(submissions.map((response) => response.json()));
	expect(outcomes.map((result) => result.type).sort()).toEqual(['failure', 'redirect']);
});

test('Admin can copy a form and edit the independent questions', async ({ page }) => {
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');

	const controller = await adminWrite(page, 'questions', {
		type: 'radio',
		title: 'Choose a track',
		options: { choices: ['Standard', 'Extended'] },
		page: 1
	});
	const followUp = await adminWrite(page, 'questions', {
		type: 'longText',
		title: 'Extended track details',
		options: { maxLength: 300 },
		required: true,
		page: 2,
		conditional: true,
		conditionquestion: [controller.id],
		conditionanswer: { [controller.id]: '1' },
		count: 9
	});
	const terms = [{ title: 'Eligibility', description: 'Read the requirements.' }];
	const source = await adminWrite(page, 'events', {
		name: 'Previous semester',
		description: 'Prior instructions',
		terms,
		questions: [controller.id, followUp.id],
		reprQuestion: controller.id,
		approvedCount: 3
	});
	const applicant = await adminWrite(page, 'users', { username: 'event-copy-fixture' });
	await adminWrite(page, 'applications', {
		responder: applicant.id,
		event: source.id,
		status: 'submitted'
	});

	await page.goto(adminOrigin + '/events/new', { waitUntil: 'networkidle' });
	await page.getByLabel('Source event').selectOption(source.id);
	await page.getByRole('button', { name: 'Copy form', exact: true }).click();
	await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}\/settings$/);
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Copy of Previous semester');
	const copyId = new URL(page.url()).pathname.split('/').at(-2)!;
	expect(copyId).not.toEqual(source.id);
	const copyResponse = await page.request.get(adminOrigin + '/api/data/events/' + copyId, {
		params: { query: JSON.stringify({ include: 'questions' }) }
	});
	expect(copyResponse.ok()).toBeTruthy();
	const copy = await copyResponse.json();
	const [copiedController, copiedFollowUp] = copy.expand.questions;
	expect(copy).toMatchObject({
		status: 'archived',
		description: 'Prior instructions',
		terms,
		approvedCount: 0,
		reprQuestion: copiedController.id,
		questions: [copiedController.id, copiedFollowUp.id]
	});
	expect(copy.questions).not.toEqual(source.questions);
	expect(copiedController).toMatchObject({ title: controller.title, page: 1, options: controller.options });
	expect(copiedFollowUp).toMatchObject({
		title: followUp.title,
		page: 2,
		options: followUp.options,
		required: true,
		conditionquestion: [copiedController.id],
		conditionanswer: { [copiedController.id]: '1' },
		count: 0
	});
	const applications = await page.request.get(adminOrigin + '/api/data/applications', {
		params: { query: JSON.stringify({ where: { event: copyId } }) }
	});
	expect(await applications.json()).toEqual([]);

	await adminWrite(page, 'questions/' + copiedFollowUp.id, { title: 'New track details' }, 'PATCH');
	const originalQuestion = await page.request.get(adminOrigin + '/api/data/questions/' + followUp.id);
	expect(await originalQuestion.json()).toMatchObject({ title: followUp.title });
});

test('Admin can set activity dates that Platform enforces on save and submit', async ({
	browser,
	page
}) => {
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');

	const planning = await adminWrite(page, 'questions', {
		type: 'activity',
		title: 'Date-bounded activity plan',
		required: true,
		page: 1,
		options: createActivityPreset('staff-plan')
	});
	const event = await adminWrite(page, 'events', {
		name: 'Activity date limits',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString(),
		responseLimit: 1,
		questions: [planning.id]
	});
	await page.goto(adminOrigin + '/events/' + event.id + '/questions', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const first = page.getByLabel('Earliest activity date');
	const last = page.getByLabel('Latest activity date');
	await expect(first).toHaveValue('');
	await expect(last).toHaveValue('');
	await first.fill('2027-02-01');
	await last.fill('2027-05-10');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(first).toBeHidden();

	const applicant = await browser.newPage();
	await applicantLogin(applicant, /\/(onboard)?$/);
	await applicant.waitForLoadState('networkidle');
	if (new URL(applicant.url()).pathname === '/onboard') {
		const onboarding = await applicant.request.post(platformOrigin + '/onboard', {
			form: { language: 'en', occupation: 'student' },
			headers: { origin: platformOrigin, accept: 'application/json' }
		});
		expect((await onboarding.json()).type).toBe('redirect');
	}
	await applicant.goto(platformOrigin + '/create/' + event.id, { waitUntil: 'networkidle' });
	await applicant.getByRole('button', { name: /Apply now/ }).click();
	await expect(applicant).toHaveURL(/\/application\/[0-9a-f-]{36}$/);
	await applicant.waitForLoadState('networkidle');
	await applicant.getByRole('button', { name: 'Add an activity session' }).click();
	const dialog = applicant.getByRole('dialog');
	const date = dialog.locator('#activity-date');
	const add = dialog.getByRole('button', { name: 'Add session', exact: true });
	await expect(date).toHaveAttribute('min', '2027-02-01');
	await expect(date).toHaveAttribute('max', '2027-05-10');
	await dialog.getByLabel(/Implementation method/).fill('Workshop');
	await dialog.getByLabel(/Content/).fill('Practice');
	await date.fill('2027-01-31');
	await expect(add).toBeDisabled();
	await expect(dialog.getByText('Activity date must be on or after 2027-02-01')).toBeVisible();

	const answerId = await applicant
		.locator('#updateAnswerForm input[name=answerId]')
		.getAttribute('value');
	const response = await applicant.request.post(applicant.url() + '?/updateAnswer', {
		form: {
			answerId: answerId!,
			answer: JSON.stringify([{ date: '2027-05-11', method: 'Workshop', content: 'Practice' }])
		},
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect((await response.json()).status).toBe(422);
	await date.fill('2027-05-10');
	await add.click();
	await expect(dialog).toBeHidden();
	await applicant.getByRole('button', { name: 'Submit Application', exact: true }).click();
	await expect(applicant).toHaveURL(platformOrigin + '/');
});

test('Admin can hide or relax preset member columns and Platform follows', async ({
	browser,
	page
}) => {
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');

	// Forms saved before the visibility flag existed have no `enabled` key on their columns.
	const legacyOptions = createMemberPreset('teacher');
	for (const field of legacyOptions.fields) delete field.enabled;
	const members = await adminWrite(page, 'questions', {
		type: 'member',
		title: 'Configurable members',
		required: true,
		page: 1,
		options: legacyOptions
	});
	const event = await adminWrite(page, 'events', {
		name: 'Configurable member columns',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString(),
		responseLimit: 1,
		questions: [members.id]
	});
	await page.goto(adminOrigin + '/events/' + event.id + '/questions', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	const column = (placeholder: string) =>
		page
			.locator('div.rounded-md.border')
			.filter({ has: page.getByPlaceholder(placeholder, { exact: true }) })
			.last()
			.getByRole('checkbox');
	await expect(column('College').nth(0)).toBeChecked();
	await expect(column('College').nth(1)).toBeChecked();
	await column('College').nth(0).click();
	await expect(column('College').nth(1)).toBeDisabled();
	await column('Department / Institute').nth(1).click();
	await expect(column('Department / Institute').nth(1)).not.toBeChecked();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByPlaceholder('College', { exact: true })).toBeHidden();
	await expect(page.getByRole('columnheader', { name: 'College' })).toHaveCount(0);
	await expect(page.getByRole('columnheader', { name: 'Department / Institute' })).toBeVisible();

	const applicant = await browser.newPage();
	await applicantLogin(applicant, /\/(onboard)?$/);
	await applicant.waitForLoadState('networkidle');
	if (new URL(applicant.url()).pathname === '/onboard') {
		const onboarding = await applicant.request.post(platformOrigin + '/onboard', {
			form: { language: 'en', occupation: 'student' },
			headers: { origin: platformOrigin, accept: 'application/json' }
		});
		expect((await onboarding.json()).type).toBe('redirect');
	}
	await applicant.goto(platformOrigin + '/create/' + event.id, { waitUntil: 'networkidle' });
	await applicant.getByRole('button', { name: /Apply now/ }).click();
	await expect(applicant).toHaveURL(/\/application\/[0-9a-f-]{36}$/);
	await applicant.waitForLoadState('networkidle');
	await expect(applicant.getByRole('columnheader', { name: 'College' })).toHaveCount(0);
	await applicant.getByRole('button', { name: 'Add member', exact: true }).click();
	const dialog = applicant.getByRole('dialog');
	await expect(dialog.getByText('College', { exact: true })).toHaveCount(0);
	await expect(dialog.getByText('Department / Institute', { exact: true })).toBeVisible();
	const inputs = dialog.locator('input');
	await inputs.nth(0).fill('Professor Lin');
	await inputs.nth(1).fill('T001');
	await inputs.nth(2).fill('lin@example.edu');
	await dialog.locator('select').selectOption('full-time');
	await dialog.getByRole('button', { name: 'Add member', exact: true }).click();
	await expect(dialog).toBeHidden();
	await expect(applicant.getByRole('cell', { name: 'Professor Lin' })).toBeVisible();

	await applicant.getByRole('button', { name: 'Submit Application', exact: true }).click();
	await expect(applicant).toHaveURL(platformOrigin + '/');
});

test('Platform keeps incomplete member rows as a draft across reloads', async ({
	browser,
	page
}) => {
	await adminLogin(page);

	const draftOptions = { ...createMemberPreset('teacher'), isControlCount: true, minCount: 2, maxCount: 6 };
	for (const field of draftOptions.fields) {
		if (field.id === 'college' || field.id === 'department') field.enabled = false;
	}
	const members = await adminWrite(page, 'questions', {
		type: 'member',
		title: 'Draft members',
		required: true,
		page: 1,
		options: draftOptions
	});
	const event = await adminWrite(page, 'events', {
		name: 'Member drafts',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString(),
		responseLimit: 1,
		questions: [members.id]
	});

	const applicant = await browser.newPage();
	await applicantLogin(applicant, /\/(onboard)?$/);
	await applicant.waitForLoadState('networkidle');
	if (new URL(applicant.url()).pathname === '/onboard') {
		const onboarding = await applicant.request.post(platformOrigin + '/onboard', {
			form: { language: 'en', occupation: 'student' },
			headers: { origin: platformOrigin, accept: 'application/json' }
		});
		expect((await onboarding.json()).type).toBe('redirect');
	}
	await applicant.goto(platformOrigin + '/create/' + event.id, { waitUntil: 'networkidle' });
	await applicant.getByRole('button', { name: /Apply now/ }).click();
	await expect(applicant).toHaveURL(/\/application\/[0-9a-f-]{36}$/);
	await applicant.waitForLoadState('networkidle');

	await applicant.getByRole('button', { name: 'Add member', exact: true }).click();
	const dialog = applicant.getByRole('dialog');
	const inputs = dialog.locator('input');
	await inputs.nth(0).fill('Professor Chen');
	await inputs.nth(1).fill('T002');
	await inputs.nth(2).fill('chen@example.edu');
	await dialog.locator('select').selectOption('full-time');
	const draftSaved = applicant.waitForResponse(
		(response) => response.url().includes('updateAnswer') && response.request().method() === 'POST'
	);
	await dialog.getByRole('button', { name: 'Add member', exact: true }).click();
	await expect(dialog).toBeHidden();
	// One member is below the minimum of two, so the answer is incomplete but still saved.
	await expect(applicant.getByText('Please provide between 2 and 6 members')).toBeVisible();
	expect((await draftSaved).ok()).toBe(true);

	await applicant.reload({ waitUntil: 'networkidle' });
	await expect(applicant.getByRole('cell', { name: 'Professor Chen' })).toBeVisible();
	await expect(applicant.getByRole('button', { name: 'Submit Application', exact: true })).toBeDisabled();
});

test('Platform lists countries in Traditional Chinese with the names used in Taiwan', async ({
	browser,
	page
}) => {
	await adminLogin(page);
	const memberOptions = createMemberPreset('teacher');
	memberOptions.fields.push({
		id: 'country',
		type: 'country',
		label: '國家/地區',
		required: false,
		enabled: true,
		builtIn: false
	});
	const members = await adminWrite(page, 'questions', {
		type: 'member',
		title: 'Members with a country',
		required: true,
		page: 1,
		options: memberOptions
	});
	const event = await adminWrite(page, 'events', {
		name: 'Country names',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString(),
		responseLimit: 1,
		questions: [members.id]
	});

	const applicant = await browser.newPage();
	await applicantLogin(applicant, /\/(onboard)?$/);
	await applicant.waitForLoadState('networkidle');
	if (new URL(applicant.url()).pathname === '/onboard') {
		const onboarding = await applicant.request.post(platformOrigin + '/onboard', {
			form: { language: 'en', occupation: 'student' },
			headers: { origin: platformOrigin, accept: 'application/json' }
		});
		expect((await onboarding.json()).type).toBe('redirect');
	}
	await applicant.goto(platformOrigin + '/create/' + event.id, { waitUntil: 'networkidle' });
	await applicant.getByRole('button', { name: /Apply now/ }).click();
	await expect(applicant).toHaveURL(/\/application\/[0-9a-f-]{36}$/);

	await applicant
		.context()
		.addCookies([{ name: 'PARAGLIDE_LOCALE', value: 'zh', url: platformOrigin }]);
	await applicant.reload({ waitUntil: 'networkidle' });
	await expect(applicant.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW');
	await applicant.getByRole('button', { name: '新增成員', exact: true }).click();
	await applicant.getByRole('combobox').filter({ hasText: '選擇國家' }).click();
	const options = applicant.getByRole('option');
	await expect(options.filter({ hasText: '馬來西亞' })).toBeVisible();
	const names = (await options.allInnerTexts()).join('\n');
	for (const name of ['馬爾地夫', '紐西蘭', '寮國', '葉門', '香港', '澳門', '台灣']) {
		expect(names).toContain(name);
	}
	expect(names).not.toMatch(/[马亚国门尔兰几岛罗维纳圣]/);
	expect(names).not.toContain('特別行政區');

	await expect(applicant.locator('[data-slot="command-item"]').first()).toHaveText(/台灣\s*TW/);
	await applicant.getByPlaceholder('搜尋國家').fill('TW');
	await expect(applicant.locator('[data-slot="command-item"]')).toHaveText([/台灣\s*TW/]);

	await applicant.getByPlaceholder('搜尋國家').fill('馬來');
	await applicant.screenshot({ path: test.info().outputPath('country-picker.png') });
	await options.filter({ hasText: '馬來西亞' }).click();
	await expect(applicant.getByRole('combobox').filter({ hasText: '馬來西亞' })).toBeVisible();
});

test('Budget drafts follow corrected fixed values and submitted answers keep theirs', async ({
	browser,
	page
}) => {
	await adminLogin(page);

	const item = {
		isConstantPrice: true,
		isLimitPrice: false,
		isLimitQuantity: false,
		calculationMethod: 'default',
		isLimitTotal: false,
		description: '',
		minFinalTotal: 0,
		maxFinalTotal: 50000
	};
	const first = {
		...item,
		name: 'First assistant',
		defaultPrice: 205,
		defaultQuantity: 0,
		isConstantQuantity: false
	};
	const locked = {
		...item,
		name: 'Second assistant',
		defaultPrice: 0,
		defaultQuantity: 0,
		isConstantQuantity: true
	};
	const budget = await adminWrite(page, 'questions', {
		type: 'budget',
		title: 'Corrected budget',
		required: true,
		page: 1,
		options: [first, locked]
	});
	const event = await adminWrite(page, 'events', {
		name: 'Budget correction',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString(),
		responseLimit: 1,
		questions: [budget.id]
	});

	const applicant = await browser.newPage();
	await applicantLogin(applicant, /\/(onboard)?$/);
	await applicant.waitForLoadState('networkidle');
	if (new URL(applicant.url()).pathname === '/onboard') {
		const onboarding = await applicant.request.post(platformOrigin + '/onboard', {
			form: { language: 'en', occupation: 'student' },
			headers: { origin: platformOrigin, accept: 'application/json' }
		});
		expect((await onboarding.json()).type).toBe('redirect');
	}
	await applicant.goto(platformOrigin + '/create/' + event.id, { waitUntil: 'networkidle' });
	await applicant.getByRole('button', { name: /Apply now/ }).click();
	await expect(applicant).toHaveURL(/\/application\/[0-9a-f-]{36}$/);
	await applicant.waitForLoadState('networkidle');
	const applicationUrl = applicant.url();
	const answerId = await applicant
		.locator('#updateAnswerForm input[name=answerId]')
		.getAttribute('value');
	const saved = await applicant.request.post(applicationUrl + '?/updateAnswer', {
		form: {
			answerId: answerId!,
			answer: JSON.stringify([{ ...first, defaultQuantity: 24 }, locked])
		},
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect((await saved.json()).type).toBe('success');
	const storedAnswer = async () => {
		const response = await page.request.get(adminOrigin + '/api/data/answers/' + answerId);
		expect(response.ok()).toBeTruthy();
		return (await response.json()).response;
	};
	const beforeCorrection = await storedAnswer();

	const correct = (price: number) =>
		adminWrite(
			page,
			'questions/' + budget.id,
			{ options: [first, { ...locked, defaultPrice: price, isConstantQuantity: false }] },
			'PATCH'
		);
	await correct(205);
	expect(await storedAnswer()).toEqual(beforeCorrection);

	await applicant.reload({ waitUntil: 'networkidle' });
	const row = (name: string) => applicant.getByRole('row').filter({ hasText: name });
	const second = row('Second assistant').getByRole('spinbutton');
	await expect(row('First assistant').getByRole('spinbutton').nth(1)).toHaveValue('24');
	await expect(second.nth(0)).toHaveValue('205');
	await expect(second.nth(1)).toBeEnabled();
	await second.nth(1).fill('10');
	await expect(row('Second assistant')).toContainText('2050');
	await applicant.getByRole('button', { name: 'Submit Application', exact: true }).click();
	await expect(applicant).toHaveURL(platformOrigin + '/');

	const submitted = await storedAnswer();
	expect(submitted[1]).toMatchObject({ defaultPrice: 205, defaultQuantity: 10 });
	await correct(300);
	expect(await storedAnswer()).toEqual(submitted);
	await applicant.goto(applicationUrl, { waitUntil: 'networkidle' });
	await expect(second.nth(0)).toHaveValue('205');
	await expect(second.nth(1)).toHaveValue('10');
	await expect(second.nth(1)).toBeDisabled();
});

test('Admin event settings save edits made during another save and keep newer values', async ({
	page
}) => {
	await adminLogin(page);
	const event = await adminWrite(page, 'events', {
		name: 'Overlapping saves',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date(Date.now() + 86_400_000).toISOString(),
		responseLimit: 1
	});
	const eventPath = '/api/data/events/' + event.id;
	const saved = async () => (await page.request.get(adminOrigin + eventPath)).json();

	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	let saves = 0;
	await page.route('**' + eventPath, async (route) => {
		if (route.request().method() === 'PATCH' && saves++ === 0) await held;
		await route.continue();
	});

	await page.goto(adminOrigin + '/events/' + event.id + '/settings', { waitUntil: 'networkidle' });
	await page.getByLabel('Allow applications without a school account').click();
	await expect.poll(() => saves).toBe(1);
	await page.getByLabel('Entry title').fill('Typed during a save');
	await page.getByLabel('Entry title').blur();
	release();
	await expect.poll(async () => (await saved()).guestTitle).toBe('Typed during a save');
	expect((await saved()).allowGuests).toBe(true);

	// Ending the event elsewhere must survive a later edit on this already open page.
	const endDate = new Date().toISOString();
	await adminWrite(page, 'events/' + event.id, { endDate }, 'PATCH');
	await page.getByLabel('Description', { exact: true }).fill('Edited afterwards');
	await page.getByLabel('Description', { exact: true }).blur();
	await expect.poll(async () => (await saved()).description).toBe('Edited afterwards');
	expect((await saved()).endDate).toBe(endDate);
});

test('Applicants without a school account apply through an emailed link', async ({
	browser,
	page
}) => {
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');

	const makeEvent = async (name: string) => {
		const question = await adminWrite(page, 'questions', {
			type: 'shortText',
			title: 'Plan',
			required: true,
			page: 1,
			options: {}
		});
		const event = await adminWrite(page, 'events', {
			name,
			startDate: new Date(Date.now() - 60_000).toISOString(),
			endDate: new Date().toISOString(),
			responseLimit: 1,
			questions: [question.id]
		});
		return { event, question };
	};
	const { event, question } = await makeEvent('Adjunct grant');
	const { event: other } = await makeEvent('Other grant');
	const eventUrl = platformOrigin + '/create/' + event.id;

	const context = await browser.newContext();
	const guest = await context.newPage();
	await guest.goto(eventUrl, { waitUntil: 'networkidle' });
	await expect(guest.getByRole('link', { name: 'Apply without a school account' })).toHaveCount(0);
	const closed = await guest.request.post(eventUrl + '/guest?/request', {
		form: { name: 'A', email: 'a@example.test', phone: '0912345678', unit: 'B', course: 'C' },
		headers: { origin: platformOrigin, accept: 'application/json' }
	});
	expect((await closed.json()).type).toBe('failure');

	await page.goto(adminOrigin + '/events/' + event.id + '/settings', { waitUntil: 'networkidle' });
	await page.getByLabel('Allow applications without a school account').click();
	await page.getByLabel('Entry title').fill('Adjunct entrance');
	await page.getByLabel('Entry title').blur();
	await expect
		.poll(async () => {
			const saved = await page.request.get(adminOrigin + '/api/data/events/' + event.id);
			const { allowGuests, guestTitle } = await saved.json();
			return [allowGuests, guestTitle];
		})
		.toEqual([true, 'Adjunct entrance']);

	// The synthetic school account uses this same address, and must stay separate.
	const school = await browser.newPage();
	await applicantLogin(school, /\/(onboard)?$/);
	const email = 'dev-applicant@example.test';

	await guest.reload({ waitUntil: 'networkidle' });
	await expect(guest.getByText('Adjunct entrance')).toBeVisible();
	await guest.getByRole('link', { name: 'Apply without a school account' }).click();
	await guest.waitForLoadState('networkidle');
	await guest.getByLabel('Name *', { exact: true }).fill('Chen Lao-Shi');
	await guest.getByLabel('Email *').fill('wrong@example.test');
	await guest.getByLabel('Contact phone *').fill('03-5715131 #12345');
	await guest.getByLabel('Hiring department or unit *').fill('Institute of Physics');
	await guest.getByLabel('Course name *').fill('Quantum Tea');
	await guest.getByRole('button', { name: 'Send application link' }).click();
	await expect(guest.getByText('wrong@example.test')).toBeVisible();
	await guest.getByRole('button', { name: /Wrong email/ }).click();
	await expect(guest.getByLabel('Course name *')).toHaveValue('Quantum Tea');
	await guest.getByLabel('Email *').fill(email);
	await guest.getByRole('button', { name: 'Send application link' }).click();
	await expect(guest.getByText(email)).toBeVisible();

	// Someone who never opened their first link can still get a new one with only their email.
	await guest.goto(eventUrl + '/guest?token=expired', { waitUntil: 'networkidle' });
	await guest.getByLabel('Email').fill(email);
	await guest.getByRole('button', { name: 'Send application link' }).click();
	const link = await guest
		.getByRole('link', { name: 'Local development link' })
		.getAttribute('href');

	// Opening the link does not use it up; pressing the button does.
	await guest.request.get(link!);
	await guest.goto(link!, { waitUntil: 'networkidle' });
	await guest.getByRole('button', { name: 'Open my application' }).click();
	await expect(guest).toHaveURL(/\/application\/[0-9a-f-]{36}$/);
	const applicationId = new URL(guest.url()).pathname.split('/').pop()!;
	const stranger = await browser.newPage();
	await stranger.goto(link!, { waitUntil: 'networkidle' });
	await expect(stranger.getByText(/used or has expired/)).toBeVisible();
	await expect(stranger.getByRole('button', { name: 'Open my application' })).toHaveCount(0);
	await expect(stranger.getByText('Get a new application link')).toBeVisible();
	await expect(stranger.getByLabel('Course name *')).toHaveCount(0);

	// The guest account works only for this event, and the school account cannot see its draft.
	const elsewhere = await guest.request.post(platformOrigin + '/create/' + other.id, {
		headers: { origin: platformOrigin, accept: 'application/json' },
		form: {}
	});
	expect((await elsewhere.json()).type).toBe('failure');
	const denied = await school.request.get(platformOrigin + '/application/' + applicationId);
	expect(denied.status()).toBe(403);
	await applicantLogin(school, /\/(onboard)?$/);

	await guest.waitForLoadState('networkidle');
	await guest.getByRole('textbox').fill('Teach physics');
	await guest.getByRole('button', { name: 'Submit Application', exact: true }).click();
	await expect(guest).toHaveURL(platformOrigin + '/');

	await page.goto(adminOrigin + '/response/' + applicationId, { waitUntil: 'networkidle' });
	await expect(page.getByText('Not school-verified')).toBeVisible();
	await expect(page.getByText('Institute of Physics')).toBeVisible();
	await expect(page.getByText('Quantum Tea')).toBeVisible();
	const exported = await page.request.post(adminOrigin + '/api/exports/applications', {
		data: {
			eventId: event.id,
			applicationIds: [applicationId],
			format: 'xlsx',
			xlsxRepresentation: 'compact',
			locale: 'zh-tw',
			fields: {
				application: [],
				applicant: ['name', 'guestVerification', 'guestUnit', 'guestCourse'],
				questionIds: []
			}
		},
		headers: { origin: adminOrigin }
	});
	expect(exported.ok()).toBeTruthy();
	const workbook = new ExcelJS.Workbook();
	await workbook.xlsx.load((await exported.body()) as never);
	const cells = JSON.stringify(workbook.worksheets.map((sheet) => sheet.getSheetValues()));
	for (const text of ['受聘單位', 'Institute of Physics', 'Quantum Tea', '未經校務系統驗證'])
		expect(cells).toContain(text);

	// Returned for edits after the entrance closed: a new link still leads back to it.
	const application = await (
		await page.request.get(adminOrigin + '/api/data/applications/' + applicationId)
	).json();
	await adminWrite(page, 'answers/' + application.response[0], { status: 'edit' }, 'PATCH');
	await adminWrite(page, 'command/decision', { ids: [applicationId], status: 'editsRequested' });
	await adminWrite(page, 'events/' + event.id, { allowGuests: false }, 'PATCH');
	const later = await browser.newPage();
	await later.goto(eventUrl + '/guest?resend', { waitUntil: 'networkidle' });
	await later.getByLabel('Email').fill('nobody@example.test');
	await later.getByRole('button', { name: 'Send application link' }).click();
	await expect(later.getByText('nobody@example.test')).toBeVisible();
	await expect(later.getByRole('link', { name: 'Local development link' })).toHaveCount(0);
	await later.getByRole('button', { name: /Wrong email/ }).click();
	await later.getByLabel('Email').fill(email.toUpperCase());
	await later.getByRole('button', { name: 'Send application link' }).click();
	await later.getByRole('link', { name: 'Local development link' }).click();
	await later.waitForLoadState('networkidle');
	await later.getByRole('button', { name: 'Open my application' }).click();
	await expect(later).toHaveURL(platformOrigin + '/application/' + applicationId);
	await later.waitForLoadState('networkidle');
	await expect(later.getByRole('textbox')).toHaveValue('Teach physics');

	// Repeated requests for one address are limited.
	const statuses: string[] = [];
	for (let attempt = 0; attempt < 6; attempt++) {
		const response = await later.request.post(eventUrl + '/guest?/resend', {
			form: { email: 'limited@example.test' },
			headers: { origin: platformOrigin, accept: 'application/json' }
		});
		statuses.push(String((await response.json()).status));
	}
	expect(statuses).toEqual(['200', '200', '200', '200', '200', '429']);

	// Deleting the event also removes its guest accounts.
	const guestId = application.responder;
	expect(
		(
			await page.request.delete(adminOrigin + '/api/data/events/' + event.id, {
				headers: { origin: adminOrigin }
			})
		).status()
	).toBe(204);
	expect((await page.request.get(adminOrigin + '/api/data/users/' + guestId)).status()).toBe(404);
	expect(question.id).toBeTruthy();
	await context.close();
});

test('Guests accept the event terms before their draft opens', async ({ browser, page }) => {
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');
	const members = await adminWrite(page, 'questions', {
		type: 'member',
		title: 'Members',
		required: true,
		page: 1,
		options: createMemberPreset('teacher')
	});
	const event = await adminWrite(page, 'events', {
		name: 'Grant with terms',
		startDate: new Date(Date.now() - 60_000).toISOString(),
		endDate: new Date().toISOString(),
		responseLimit: 1,
		allowGuests: true,
		terms: [{ title: 'Rules', description: 'Be kind' }],
		questions: [members.id]
	});
	const guest = await browser.newPage();
	await guest.goto(platformOrigin + '/create/' + event.id + '/guest', {
		waitUntil: 'networkidle'
	});
	await guest.getByLabel('Name *', { exact: true }).fill('Lin Lao-Shi');
	await guest.getByLabel('Email *').fill('lin@example.test');
	await guest.getByLabel('Contact phone *').fill('0912345678');
	await guest.getByLabel('Hiring department or unit *').fill('Physics');
	await guest.getByLabel('Course name *').fill('Tea');
	await guest.getByRole('button', { name: 'Send application link' }).click();
	await guest.getByRole('link', { name: 'Local development link' }).click();
	await guest.waitForLoadState('networkidle');
	await guest.getByRole('button', { name: 'Open my application' }).click();
	const terms = guest.getByRole('dialog');
	await expect(terms.getByText('Be kind')).toBeVisible();
	await terms.getByRole('checkbox').click();
	await terms.getByRole('button', { name: /Apply now/ }).click();
	await expect(guest).toHaveURL(/\/application\/[0-9a-f-]{36}$/);
	await expect(guest.getByRole('cell', { name: 'Lin Lao-Shi' })).toBeVisible();
	await expect(guest.getByRole('cell', { name: 'lin@example.test' })).toBeVisible();
	await expect(guest.getByRole('cell', { name: /guest-/ })).toHaveCount(0);
});

test('Admin Users filters populate and filter after the users load', async ({ page }) => {
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');

	const firstUser = 'filter-first@example.test';
	const secondUser = 'filter-second@example.test';
	await adminWrite(page, 'users', {
		username: 'filter-first',
		email: firstUser,
		occupation: 'student',
		department: 'Engineering',
		dept: 'Computing'
	});
	await adminWrite(page, 'users', {
		username: 'filter-second',
		email: secondUser,
		occupation: 'teacher',
		department: 'Science',
		dept: 'Physics'
	});

	await page.goto(adminOrigin + '/users');
	const firstRow = page.getByRole('row').filter({ hasText: firstUser });
	const secondRow = page.getByRole('row').filter({ hasText: secondUser });
	await expect(firstRow).toBeVisible();
	await expect(secondRow).toBeVisible();

	await firstRow.locator('button[aria-haspopup="menu"]').click();
	await page.getByRole('menuitem', { name: 'Quick Edit' }).click();
	const quickEdit = page.getByRole('dialog');
	await expect(quickEdit.getByLabel('Occupation')).toHaveValue('student');
	await expect(quickEdit.getByText('Verified affiliation', { exact: true })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(quickEdit).toBeHidden();

	for (const [label, value] of [
		['Occupation', 'student'],
		['College', 'Engineering'],
		['Department', 'Computing']
	]) {
		const trigger = page.getByRole('combobox', { name: label, exact: true });
		const option = page.getByRole('option', { name: value, exact: true });
		await trigger.click();
		await option.click();
		await page.keyboard.press('Escape');
		await expect(firstRow).toBeVisible();
		await expect(secondRow).toHaveCount(0);

		await trigger.click();
		await option.click();
		await page.keyboard.press('Escape');
		await expect(secondRow).toBeVisible();
	}
});

test('Admin rejects repeated password guesses for an account', async ({ request }) => {
	for (let i = 0; i < 9; i++) {
		const response = await request.post(adminOrigin + '/auth', {
			form: { email: 'unknown-admin@example.test', password: 'wrong-password' },
			headers: { origin: adminOrigin, accept: 'application/json' }
		});
		expect((await response.json()).status).toBe(i < 8 ? 401 : 429);
	}
});
