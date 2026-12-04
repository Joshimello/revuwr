import {
	activityStructureFingerprint,
	createActivityPreset,
	getActivityDisplayValue,
	getActivityFieldLabel,
	getActivityRowNumberLabel,
	isActivityOptionsV2,
	normalizeActivityAnswer,
	validateActivityAnswer,
	validateActivityDateLimits,
	validateActivitySchema
} from '@repo/form-schema';
import { describe, expect, it } from 'vitest';

describe('activity field schema', () => {
	it('creates scheduled-session and staff-plan presets', () => {
		const scheduled = createActivityPreset('scheduled-session');
		const staff = createActivityPreset('staff-plan');

		expect(scheduled.showRowNumber).toBe(false);
		expect(scheduled.fields.map((field) => field.id)).toEqual([
			'date',
			'startTime',
			'endTime',
			'topic',
			'form',
			'location',
			'note'
		]);
		expect(staff.showRowNumber).toBe(true);
		expect(staff.fields.map((field) => field.id)).toEqual([
			'date',
			'method',
			'content',
			'speaker',
			'note'
		]);
		expect(staff.fields.filter((field) => field.required).map((field) => field.id)).toEqual([
			'date',
			'method',
			'content'
		]);
		expect(validateActivitySchema(staff)).toBeNull();
		expect(isActivityOptionsV2(staff)).toBe(true);
		expect(getActivityRowNumberLabel(staff, 'zh-tw')).toBe('場次');
	});

	it('validates configured fields, counts, choices, and scheduled time ranges', () => {
		const staff = createActivityPreset('staff-plan');
		staff.isControlCount = true;
		staff.minCount = 1;
		staff.maxCount = 2;
		staff.fields.push({
			id: 'custom-confirmed',
			type: 'boolean',
			label: 'Confirmed',
			required: true,
			enabled: true,
			builtIn: false
		});
		const validStaffRow = {
			date: '2026-07-10',
			method: 'Workshop',
			content: 'Discuss teaching priorities',
			'custom-confirmed': false
		};

		expect(validateActivityAnswer(staff, [validStaffRow], true).valid).toBe(true);
		expect(
			validateActivityAnswer(staff, [{ ...validStaffRow, date: '2026-02-30' }], true).error?.code
		).toBe('invalid_date');
		expect(
			validateActivityAnswer(staff, [{ ...validStaffRow, method: '' }], true).error?.fieldId
		).toBe('method');
		expect(validateActivityAnswer(staff, [], true).valid).toBe(false);

		const scheduled = createActivityPreset('scheduled-session');
		const row = {
			date: '2026-07-10',
			startTime: '14:00',
			endTime: '13:00',
			topic: 'Workshop',
			form: 'physical',
			location: 'Room 101'
		};
		expect(validateActivityAnswer(scheduled, [row], true).error?.code).toBe('invalid_time_range');
		expect(validateActivityAnswer(scheduled, [{ ...row, endTime: '15:00' }], true).valid).toBe(
			true
		);
		expect(validateActivityAnswer(scheduled, [{ ...row, form: 'hybrid' }], true).error?.code).toBe(
			'invalid_choice'
		);
	});

	it('supports optional inclusive activity dates and rejects invalid date settings', () => {
		const options = createActivityPreset('staff-plan');
		const activity = (date: string) => [{ date, method: 'Workshop', content: 'Practice' }];
		const minDate = '2027-02-01';
		const maxDate = '2027-05-10';
		const bounded = { ...options, minDate, maxDate };

		expect(validateActivityDateLimits(options)).toBeNull();
		expect(validateActivityDateLimits(bounded)).toBeNull();
		expect(validateActivityDateLimits({ minDate: '2027-02-29' })).toBeTruthy();
		expect(validateActivityDateLimits({ minDate: maxDate, maxDate: minDate })).toBeTruthy();
		expect(validateActivityAnswer(options, activity('2027-01-31'), true).valid).toBe(true);
		expect(validateActivityAnswer(options, activity('2027-05-11'), true).valid).toBe(true);
		expect(validateActivityAnswer(bounded, activity(minDate), true).valid).toBe(true);
		expect(validateActivityAnswer(bounded, activity(maxDate), true).valid).toBe(true);
		expect(validateActivityAnswer(bounded, activity('2027-01-31'), true).error?.code).toBe(
			'date_before_minimum'
		);
		expect(validateActivityAnswer(bounded, activity('2027-05-11'), true).error?.code).toBe(
			'date_after_maximum'
		);
		expect(validateActivityAnswer({ ...options, minDate }, activity('2028-01-01'), true).valid).toBe(
			true
		);
		expect(validateActivityAnswer({ ...options, maxDate }, activity('2026-01-01'), true).valid).toBe(
			true
		);
	});

	it('normalizes enabled fields and keeps display-only edits out of the structure fingerprint', () => {
		const options = createActivityPreset('staff-plan');
		const before = activityStructureFingerprint(options);
		options.fields[1].label = '進行方式';
		options.rowNumberLabel = '序號';

		expect(activityStructureFingerprint(options)).toBe(before);
		expect(getActivityFieldLabel(options.fields[1], 'zh-tw')).toBe('進行方式');
		expect(
			getActivityDisplayValue(
				{
					id: 'custom',
					type: 'boolean',
					required: false,
					enabled: true,
					builtIn: false
				},
				false,
				'zh-tw'
			)
		).toBe('否');

		options.fields.find((field) => field.id === 'speaker')!.enabled = false;
		const normalized = normalizeActivityAnswer(options, [
			{
				date: ' 2026-07-10 ',
				method: ' Workshop ',
				content: ' Content ',
				speaker: 'discard me',
				unknown: 'discard me too'
			}
		]);
		expect(normalized[0]).toEqual({
			date: '2026-07-10',
			method: 'Workshop',
			content: 'Content'
		});
	});
});
