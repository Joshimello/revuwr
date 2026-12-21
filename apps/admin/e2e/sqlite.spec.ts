import { expect, test, type Page } from '@playwright/test';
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
	await page.goto(adminOrigin + '/auth', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('admin@example.test');
	await page.getByLabel('Password').fill('revuwr-local-dev');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL(adminOrigin + '/events');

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
