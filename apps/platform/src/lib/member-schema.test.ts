import {
	createMemberPreset,
	getMemberDisplayValue,
	isMemberOptionsV2,
	memberRowFromProfile,
	memberTypeMatchesOccupation,
	normalizeMemberAnswer,
	validateMemberAnswer,
	validateMemberSchema
} from '@repo/form-schema';
import { describe, expect, it } from 'vitest';

describe('member field schema', () => {
	it('creates the required student and teacher presets', () => {
		const student = createMemberPreset('student');
		const teacher = createMemberPreset('teacher');

		expect(student.fields.map((field) => field.id)).toEqual([
			'name',
			'identifier',
			'email',
			'phone',
			'college',
			'year',
			'country'
		]);
		expect(teacher.fields.map((field) => field.id)).toEqual([
			'name',
			'identifier',
			'email',
			'college',
			'department',
			'title'
		]);
		expect(teacher.fields.some((field) => field.id === 'phone')).toBe(false);
		expect(teacher.fields.every((field) => field.required)).toBe(true);
		expect(validateMemberSchema(student)).toBeNull();
		expect(isMemberOptionsV2(student)).toBe(true);
	});

	it('validates nested fields, custom booleans, choices, and counts', () => {
		const options = createMemberPreset('teacher');
		options.isControlCount = true;
		options.minCount = 1;
		options.maxCount = 2;
		options.fields.push({
			id: 'custom-community',
			type: 'boolean',
			label: '是否同時申請其它跨域富學社群',
			required: true,
			builtIn: false
		});
		const validRow = {
			name: 'Professor Lin',
			identifier: 'T001',
			email: 'lin@example.edu',
			college: '工學院',
			department: '電機系',
			title: 'full-time',
			'custom-community': false
		};

		expect(validateMemberAnswer(options, [validRow], true).valid).toBe(true);
		expect(validateMemberAnswer(options, [{ ...validRow, email: 'bad' }], true).valid).toBe(false);
		expect(
			validateMemberAnswer(options, [{ ...validRow, 'custom-community': '' }], true).valid
		).toBe(false);
		expect(validateMemberAnswer(options, [validRow, validRow], true).error?.code).toBe(
			'duplicate_identifier'
		);
		expect(validateMemberAnswer(options, [], true).valid).toBe(false);
		expect(getMemberDisplayValue(options.fields.at(-1)!, false, 'zh')).toBe('否');
	});

	it('autofills matching profiles and strips unknown response keys', () => {
		const options = createMemberPreset('student');
		const row = memberRowFromProfile(options, {
			name: 'Student',
			username: 'S001',
			email: 'student@example.edu',
			phone: '0912345678',
			department: '工學院',
			year: 'undergrad-2',
			country: 'TW'
		});

		expect(row.identifier).toBe('S001');
		expect(row.college).toBe('工學院');
		expect(memberTypeMatchesOccupation('student', 'student')).toBe(true);
		expect(memberTypeMatchesOccupation('teacher', 'student')).toBe(false);
		expect(
			normalizeMemberAnswer(options, [{ ...row, unknown: 'discard me' }])[0]
		).not.toHaveProperty('unknown');
	});
});
