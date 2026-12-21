import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/emails/application-summary', () => ({
	generateApplicationSummaryEmail: () => '<p>Application summary</p>'
}));

const data = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }));
vi.mock('@repo/db', () => ({
	getRecord: data.read,
	saveRecord: data.write,
	transaction: (work: () => unknown) => work()
}));
vi.mock('@repo/db/files', () => ({}));

import { actions } from './+page.server';
import type { ExpandedApplication, ExpandedResponse } from './types';
import type { QuestionsResponse } from '@repo/db/types';
import { createMemberPreset } from '@repo/form-schema';

function question(type: string, overrides: Partial<QuestionsResponse> = {}): QuestionsResponse {
	return {
		id: `${type}-question`,
		type,
		required: true,
		conditional: false,
		conditionquestion: [],
		conditionanswer: null,
		options: {},
		...overrides
	} as QuestionsResponse;
}

function answer(answerQuestion: QuestionsResponse, response: unknown): ExpandedResponse {
	return {
		id: `${answerQuestion.id}-answer`,
		application: 'application-id',
		question: answerQuestion.id,
		response,
		status: '',
		valid: true,
		expand: { question: answerQuestion }
	} as ExpandedResponse;
}

function application(
	applicationAnswers: ExpandedResponse[],
	status = 'draft'
): ExpandedApplication {
	return {
		id: 'application-id',
		responder: 'user-id',
		status,
		expand: {
			event: {
				id: 'event-id',
				name: 'Test event',
				status: 'active'
			},
			response: applicationAnswers
		}
	} as ExpandedApplication;
}

function actionEvent(
	app: ExpandedApplication,
	options: {
		request?: Request;
		emailResult?: unknown;
	}
) {
	const applicationUpdate = vi.fn();
	const answerUpdate = vi.fn();
	data.read.mockImplementation((resource: string) => (resource === 'applications' ? app : {}));
	data.write.mockImplementation((resource: string, changes: unknown, id: string) =>
		(resource === 'applications' ? applicationUpdate : answerUpdate)(id, changes)
	);
	const emailSend = vi
		.fn()
		.mockResolvedValue(options.emailResult ?? { data: { id: 'email-id' }, error: null });

	return {
		event: {
			params: { id: app.id },
			request: options.request ?? new Request('http://localhost/application/application-id'),
			locals: {
				user: { id: 'user-id', email: 'student@example.com' },
				rs: { emails: { send: emailSend } }
			}
		},
		applicationUpdate,
		answerUpdate,
		emailSend
	};
}

describe('application actions', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it('rejects a stale valid flag when the actual required response is empty', async () => {
		const budget = question('budget', {
			options: [
				{
					name: 'Materials',
					defaultPrice: 0,
					defaultQuantity: 0,
					isConstantPrice: false,
					isConstantQuantity: false,
					calculationMethod: 'default',
					minFinalTotal: 1,
					maxFinalTotal: 5000
				}
			]
		});
		const fixture = actionEvent(application([answer(budget, null)]), {});

		const result = await actions.submit!(fixture.event as never);

		expect(result).toMatchObject({
			status: 422,
			data: {
				invalidAnswers: [{ answerId: 'budget-question-answer' }]
			}
		});
		expect(fixture.applicationUpdate).not.toHaveBeenCalled();
		expect(fixture.emailSend).not.toHaveBeenCalled();
	});

	it('does not save an invalid answer update', async () => {
		const requiredText = question('shortText');
		const app = application([answer(requiredText, null)]);
		const formData = new FormData();
		formData.set('answerId', 'shortText-question-answer');
		formData.set('answer', JSON.stringify(null));
		const fixture = actionEvent(app, {
			request: new Request('http://localhost/application/application-id?/updateAnswer', {
				method: 'POST',
				body: formData
			})
		});

		const result = await actions.updateAnswer!(fixture.event as never);

		expect(result).toMatchObject({
			status: 422,
			data: { message: 'Please fill in this field' }
		});
		expect(fixture.answerUpdate).not.toHaveBeenCalled();
	});

	function updateRequest(answerId: string, response: unknown, draft = false) {
		const formData = new FormData();
		formData.set('answerId', answerId);
		formData.set('answer', JSON.stringify(response));
		if (draft) formData.set('draft', '1');
		return new Request('http://localhost/application/application-id?/updateAnswer', {
			method: 'POST',
			body: formData
		});
	}

	const incompleteMembers = [
		{ name: 'Convener', identifier: 'T001', email: 'convener@example.com' },
		{ name: 'Second', identifier: 'T002', email: 'second@example.com' }
	];

	it('saves incomplete member rows as an invalid draft', async () => {
		const members = question('member', { options: createMemberPreset('teacher') });
		const fixture = actionEvent(application([answer(members, null)]), {
			request: updateRequest('member-question-answer', incompleteMembers, true)
		});

		const result = await actions.updateAnswer!(fixture.event as never);

		expect(result).toMatchObject({ success: true });
		expect(fixture.answerUpdate).toHaveBeenCalledWith('member-question-answer', {
			response: incompleteMembers,
			valid: false
		});
	});

	it('still rejects incomplete member rows without the draft flag', async () => {
		const members = question('member', { options: createMemberPreset('teacher') });
		const fixture = actionEvent(application([answer(members, null)]), {
			request: updateRequest('member-question-answer', incompleteMembers)
		});

		const result = await actions.updateAnswer!(fixture.event as never);

		expect(result).toMatchObject({ status: 422 });
		expect(fixture.answerUpdate).not.toHaveBeenCalled();
	});

	it('does not accept invalid drafts for non-row questions or malformed rows', async () => {
		const requiredText = question('shortText');
		const textFixture = actionEvent(application([answer(requiredText, null)]), {
			request: updateRequest('shortText-question-answer', null, true)
		});
		expect(await actions.updateAnswer!(textFixture.event as never)).toMatchObject({ status: 422 });

		const members = question('member', { options: createMemberPreset('teacher') });
		const memberFixture = actionEvent(application([answer(members, null)]), {
			request: updateRequest('member-question-answer', 'not rows', true)
		});
		expect(await actions.updateAnswer!(memberFixture.event as never)).toMatchObject({
			status: 422
		});
		expect(memberFixture.answerUpdate).not.toHaveBeenCalled();
	});

	it('does not submit an application with an incomplete member draft', async () => {
		const members = question('member', { options: createMemberPreset('teacher') });
		const fixture = actionEvent(application([answer(members, incompleteMembers)]), {});

		const result = await actions.submit!(fixture.event as never);

		expect(result).toMatchObject({
			status: 422,
			data: { invalidAnswers: [{ answerId: 'member-question-answer' }] }
		});
		expect(fixture.applicationUpdate).not.toHaveBeenCalled();
	});

	it('does not save an answer for a hidden conditional question', async () => {
		const controller = question('radio', { id: 'controller' });
		const hiddenQuestion = question('shortText', {
			id: 'hidden',
			conditional: true,
			conditionquestion: ['controller'],
			conditionanswer: { controller: '1' }
		});
		const app = application([
			answer(controller, { selected: 0, others: null }),
			answer(hiddenQuestion, null)
		]);
		const formData = new FormData();
		formData.set('answerId', 'hidden-answer');
		formData.set('answer', JSON.stringify('Not applicable'));
		const fixture = actionEvent(app, {
			request: new Request('http://localhost/application/application-id?/updateAnswer', {
				method: 'POST',
				body: formData
			})
		});

		const result = await actions.updateAnswer!(fixture.event as never);

		expect(result).toMatchObject({
			status: 409,
			data: { message: 'This question is not applicable to this application' }
		});
		expect(fixture.answerUpdate).not.toHaveBeenCalled();
	});

	it('submits with exactly one matching budget variant from an eight-way condition set', async () => {
		const radioOptions = { choices: ['First', 'Second'], isOthers: false };
		const bilingual = question('radio', { id: 'bilingual', options: radioOptions });
		const group = question('radio', { id: 'group', options: radioOptions });
		const crossCollege = question('radio', { id: 'cross-college', options: radioOptions });
		const conditionIds = ['bilingual', 'group', 'cross-college'];
		const combinations = [
			['1', '0', '1'],
			['1', '0', '0'],
			['1', '1', '1'],
			['1', '1', ''],
			['0', '0', '1'],
			['0', '0', '0'],
			['0', '1', '1'],
			['0', '1', '0']
		];
		const budgetRules = [
			{
				name: 'Materials',
				defaultPrice: 0,
				defaultQuantity: 0,
				isConstantPrice: false,
				isConstantQuantity: false,
				calculationMethod: 'default',
				minFinalTotal: 1,
				maxFinalTotal: 20000
			}
		];
		const budgetAnswers = combinations.map(([bilingualValue, groupValue, crossValue], index) => {
			const budget = question('budget', {
				id: `budget-${index}`,
				conditional: true,
				conditionquestion: conditionIds,
				conditionanswer: {
					bilingual: bilingualValue,
					group: groupValue,
					'cross-college': crossValue
				},
				options: budgetRules
			});
			const isMatchingVariant = bilingualValue === '1' && groupValue === '1' && crossValue === '';
			return answer(
				budget,
				isMatchingVariant ? [{ defaultPrice: 1000, defaultQuantity: 1 }] : null
			);
		});
		const fixture = actionEvent(
			application([
				answer(bilingual, { selected: 1, others: null }),
				answer(group, { selected: 1, others: null }),
				answer(crossCollege, { selected: 0, others: null }),
				...budgetAnswers
			]),
			{}
		);

		await expect(actions.submit!(fixture.event as never)).rejects.toMatchObject({
			status: 303,
			location: '/'
		});
		expect(fixture.applicationUpdate).toHaveBeenCalledWith('application-id', {
			status: 'submitted',
			submissionTime: expect.any(String)
		});
	});

	it('commits a valid submission even when confirmation email delivery fails', async () => {
		const fixture = actionEvent(application([answer(question('info'), null)]), {
			emailResult: { data: null, error: { message: 'Email unavailable' } }
		});
		vi.spyOn(console, 'error').mockImplementation(() => undefined);

		await expect(actions.submit!(fixture.event as never)).rejects.toMatchObject({
			status: 303,
			location: '/'
		});

		expect(fixture.applicationUpdate).toHaveBeenCalledWith('application-id', {
			status: 'submitted',
			submissionTime: expect.any(String)
		});
		expect(fixture.emailSend).toHaveBeenCalledOnce();
	});

	it('treats retrying an already submitted application as an idempotent success', async () => {
		const fixture = actionEvent(
			application([answer(question('shortText'), null)], 'submitted'),
			{}
		);

		await expect(actions.submit!(fixture.event as never)).rejects.toMatchObject({
			status: 303,
			location: '/'
		});

		expect(fixture.applicationUpdate).not.toHaveBeenCalled();
		expect(fixture.emailSend).not.toHaveBeenCalled();
	});
});
