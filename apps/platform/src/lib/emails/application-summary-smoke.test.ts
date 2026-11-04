import { createActivityPreset, createMemberPreset } from '@repo/form-schema';
import { expect, test } from 'vitest';
import { generateApplicationSummaryEmail } from './application-summary';

test('renders flexible member and activity tables in the submission email', async () => {
	const memberOptions = createMemberPreset('teacher');
	memberOptions.fields.push({
		id: 'other-community',
		type: 'boolean',
		label: '是否同時申請其它跨域富學社群',
		required: true,
		builtIn: false
	});
	const activityOptions = createActivityPreset('staff-plan');
	activityOptions.fields.push({
		id: 'status',
		type: 'select',
		label: 'Activity status / 活動狀態',
		required: false,
		enabled: true,
		builtIn: false,
		choices: [
			{ id: 'planned', label: 'Planned / 規劃中' },
			{ id: 'confirmed', label: 'Confirmed / 已確認' }
		]
	});
	const html = generateApplicationSummaryEmail({
		id: 'application-1',
		expand: {
			event: { name: 'Flexible Staff Form' },
			response: [
				{
					response: [
						{
							name: '測試教授',
							identifier: 'TEST-STAFF-001',
							email: 'test-professor@example.edu',
							college: '竹師教育學院',
							department: '學科所',
							title: 'full-time',
							'other-community': false
						}
					],
					expand: {
						question: {
							title: 'Staff members / 教職員成員',
							type: 'member',
							page: 1,
							options: memberOptions
						}
					}
				},
				{
					response: [
						{
							date: '2026-08-28',
							method: 'Workshop / 工作坊',
							content: '1. Discuss teaching priorities\n2. Design student feedback questionnaire',
							speaker: 'XX University, XX Department, Professor Chen',
							note: 'E2E submission test row',
							status: 'confirmed'
						}
					],
					expand: {
						question: {
							title: 'Staff activity plan / 教職員活動規劃',
							type: 'activity',
							page: 1,
							options: activityOptions
						}
					}
				}
			]
		}
	} as never);

	expect(html).toContain('是否同時申請其它跨域富學社群');
	expect(html).toContain('Confirmed / 已確認');
	expect(html).toContain('TEST-STAFF-001');
	expect(html).toContain(
		'1. Discuss teaching priorities\n2. Design student feedback questionnaire'
	);
	expect(html.match(/<table/g)).toHaveLength(5);
	expect(html).not.toContain('>Time<');
});

test('escapes applicant answers and labels in HTML email', () => {
	const html = generateApplicationSummaryEmail({
		id: 'application-2',
		expand: {
			event: { name: '<b>Event</b>' },
			response: [
				{
					response: '<img src=x onerror=alert(1)>',
					expand: { question: { title: 'A & B', type: 'shortText', page: 1 } }
				}
			]
		}
	} as never);

	expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
	expect(html).toContain('&lt;b&gt;Event&lt;/b&gt;');
	expect(html).toContain('A &amp; B');
	expect(html).not.toContain('<img');
});
