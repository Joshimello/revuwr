import { evaluateBudgetFormula } from '@repo/form-schema';
import { m } from '$lib/paraglide/messages.js';
import { getLocale } from '$lib/paraglide/runtime.js';
import type { QuestionsResponse } from '@repo/db/types';
import { shouldShowConditionalQuestion } from './conditional-utils';
import type { ExpandedResponse } from './types';
import {
	getActivityDateLimits,
	isActivityOptionsV2,
	isMemberOptionsV2,
	normalizeActivityAnswer,
	normalizeMemberAnswer,
	validateActivityAnswer,
	validateActivityDate,
	validateMemberAnswer
} from '@repo/form-schema';

export type ValidationResult =
	| { valid: true; code: null; message: '' }
	| { valid: false; code: string; message: string };

export type InvalidAnswer = {
	answerId: string;
	questionId: string;
	index: number;
	code: string;
	message: string;
};

export type ApplicationValidationResult = {
	valid: boolean;
	invalidAnswers: InvalidAnswer[];
};

type UnknownRecord = Record<string, unknown>;

type BudgetRule = {
	name?: string;
	defaultPrice?: unknown;
	isConstantPrice?: boolean;
	isLimitPrice?: boolean;
	maxPrice?: unknown;
	minPrice?: unknown;
	defaultQuantity?: unknown;
	isConstantQuantity?: boolean;
	isLimitQuantity?: boolean;
	maxQuantity?: unknown;
	minQuantity?: unknown;
	calculationMethod?: string;
	roundingMethod?: 'none' | 'round' | 'floor' | 'ceil';
	roundingDecimalPlaces?: unknown;
	customFormula?: string;
	rangeTable?: {
		input?: unknown[];
		output?: unknown[];
	};
	isLimitTotal?: boolean;
	maxTotal?: unknown;
	minTotal?: unknown;
	requestExplaination?: boolean;
	minFinalTotal?: unknown;
	maxFinalTotal?: unknown;
};

type BudgetValue = {
	defaultPrice?: unknown;
	defaultQuantity?: unknown;
	explaination?: unknown;
};

const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const phoneRegex = /^(?:\+8869\d{8}|09\d{8})$/;

const fileTypes: Record<string, string[]> = {
	pdf: ['.pdf'],
	image: ['.gif', '.heic', '.heif', '.jpeg', '.jpg', '.png', '.svg', '.webp'],
	audio: ['.aac', '.flac', '.m4a', '.mp3', '.ogg', '.wav'],
	video: ['.avi', '.flv', '.m4v', '.mkv', '.mov', '.mp4', '.mpeg', '.mpg', '.webm', '.wmv'],
	document: ['.doc', '.docx', '.odt', '.pdf', '.rtf', '.txt', '.wpd'],
	spreadsheet: ['.csv', '.ods', '.xls', '.xlsx'],
	presentation: ['.key', '.odp', '.ppt', '.pptx']
};

function valid(): ValidationResult {
	return { valid: true, code: null, message: '' };
}

function invalid(code: string, message: string): ValidationResult {
	return { valid: false, code, message };
}

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBlank(value: unknown): boolean {
	return typeof value !== 'string' || value.trim() === '';
}

function asFiniteNumber(value: unknown): number | null {
	const number = Number(value || 0);
	return Number.isFinite(number) ? number : null;
}

function optionRecord(question: QuestionsResponse): UnknownRecord {
	return isRecord(question.options) ? question.options : {};
}

function validateText(
	question: QuestionsResponse,
	response: unknown,
	format?: RegExp,
	formatMessage?: string,
	allowNumericValue = false
): ValidationResult {
	if (response == null || response === '') {
		return question.required ? invalid('required', m.validation_required()) : valid();
	}
	if (typeof response !== 'string' && !(allowNumericValue && typeof response === 'number')) {
		return invalid('invalid_type', m.validation_format());
	}
	const text = response.toString();

	const options = optionRecord(question);
	if (
		options.isMaxLength === true &&
		typeof options.maxLength === 'number' &&
		text.length > options.maxLength
	) {
		return invalid('max_length', m.validation_max_length({ max: options.maxLength }));
	}
	if (question.required && text.trim() === '') {
		return invalid('required', m.validation_required());
	}
	if (text.length > 0 && format && !format.test(text)) {
		return invalid('invalid_format', formatMessage ?? m.validation_invalid());
	}
	return valid();
}

function validateRadio(question: QuestionsResponse, response: unknown): ValidationResult {
	if (response == null) {
		return question.required ? invalid('required', m.validation_select_one()) : valid();
	}
	if (!isRecord(response)) {
		return invalid('invalid_type', m.validation_format());
	}

	const options = optionRecord(question);
	const choices = Array.isArray(options.choices) ? options.choices : [];
	const selected = response.selected;
	if (selected == null) {
		return question.required ? invalid('required', m.validation_select_one()) : valid();
	}
	if (!Number.isInteger(selected)) {
		return invalid('invalid_selection', m.validation_select_valid());
	}

	const isOthers = options.isOthers === true;
	const maxIndex = choices.length - 1 + (isOthers ? 1 : 0);
	if ((selected as number) < 0 || (selected as number) > maxIndex) {
		return invalid('invalid_selection', m.validation_select_valid());
	}
	if (isOthers && selected === choices.length && isBlank(response.others)) {
		return invalid('others_required', m.validation_others());
	}
	return valid();
}

function validateCheckbox(question: QuestionsResponse, response: unknown): ValidationResult {
	if (response == null) {
		return question.required ? invalid('required', m.validation_select_one()) : valid();
	}
	if (!isRecord(response) || !Array.isArray(response.selected)) {
		return invalid('invalid_type', m.validation_format());
	}

	const options = optionRecord(question);
	const choices = Array.isArray(options.choices) ? options.choices : [];
	const isOthers = options.isOthers === true;
	const maxIndex = choices.length - 1 + (isOthers ? 1 : 0);
	const selected = response.selected;

	if (
		selected.some(
			(index) => !Number.isInteger(index) || (index as number) < 0 || (index as number) > maxIndex
		) ||
		new Set(selected).size !== selected.length
	) {
		return invalid('invalid_selection', m.validation_select_valid_many());
	}
	if (question.required && selected.length === 0) {
		return invalid('required', m.validation_select_one());
	}
	if (
		options.isMaxSelections === true &&
		typeof options.maxSelections === 'number' &&
		selected.length > options.maxSelections
	) {
		return invalid('max_selections', m.validation_max_selections({ max: options.maxSelections }));
	}
	if (isOthers && selected.includes(choices.length) && isBlank(response.others)) {
		return invalid('others_required', m.validation_others());
	}
	return valid();
}

function validateCountedArray(
	question: QuestionsResponse,
	response: unknown,
	itemType: 'member' | 'activity'
): ValidationResult {
	const addOne =
		itemType === 'member' ? m.validation_add_member : m.validation_add_activity;
	const countRange =
		itemType === 'member' ? m.validation_member_count : m.validation_activity_count;
	if (response == null) {
		return question.required ? invalid('required', addOne()) : valid();
	}
	if (!Array.isArray(response)) {
		return invalid('invalid_type', m.validation_format());
	}
	if (question.required && response.length === 0) {
		return invalid('required', addOne());
	}

	const options = optionRecord(question);
	if (options.isControlCount === true) {
		const minCount = typeof options.minCount === 'number' ? options.minCount : 0;
		const maxCount =
			typeof options.maxCount === 'number' ? options.maxCount : Number.POSITIVE_INFINITY;
		if (response.length < minCount || response.length > maxCount) {
			return invalid(
				'count_range',
				countRange({ min: minCount, max: maxCount })
			);
		}
	}
	if (response.some((item) => !isRecord(item))) {
		return invalid('invalid_type', m.validation_format());
	}
	return valid();
}

function validateFiles(question: QuestionsResponse, response: unknown): ValidationResult {
	if (response == null) {
		return question.required ? invalid('required', m.validation_file_required()) : valid();
	}
	if (!Array.isArray(response)) {
		return invalid('invalid_type', m.validation_format());
	}
	if (response.length === 0) {
		return question.required ? invalid('required', m.validation_file_required()) : valid();
	}
	if (
		response.some(
			(item) =>
				!isRecord(item) ||
				typeof item.collectionId !== 'string' ||
				typeof item.recordId !== 'string' ||
				!Array.isArray(item.files) ||
				item.files.some((file) => typeof file !== 'string')
		)
	) {
		return invalid('invalid_file_reference', m.validation_file_reference());
	}

	const options = optionRecord(question);
	if (
		options.isMaxFiles === true &&
		typeof options.maxFiles === 'number' &&
		response.length > options.maxFiles
	) {
		return invalid('max_files', m.validation_max_files({ max: options.maxFiles }));
	}

	const specificTypes = Array.isArray(options.specificTypes)
		? options.specificTypes
				.map((type) => (isRecord(type) && typeof type.value === 'string' ? type.value : null))
				.filter((type): type is string => type !== null)
		: [];
	if (options.isSpecificTypes === true && specificTypes.length > 0) {
		const allowedExtensions = specificTypes.flatMap((type) => fileTypes[type] ?? []);
		const filenames = response.flatMap((item) => (item as UnknownRecord).files as string[]);
		if (
			filenames.some((file) => {
				const extension = file.includes('.') ? `.${file.split('.').pop()?.toLowerCase()}` : '';
				return !allowedExtensions.includes(extension);
			})
		) {
			return invalid('invalid_file_type', m.validation_file_type());
		}
	}
	return valid();
}

type BudgetCalculationValue = {
	price: number;
	quantity: number;
};

function calculateBudgetItem(
	rule: BudgetRule,
	value: BudgetCalculationValue,
	values: BudgetCalculationValue[]
): number | null {
	let total: number | null;
	if (!rule.calculationMethod || rule.calculationMethod === 'default') {
		total = value.price * value.quantity;
	} else {
		const formulaValue = evaluateBudgetFormula(
			rule.customFormula,
			values.map(({ price, quantity }) => ({ defaultPrice: price, defaultQuantity: quantity }))
		);
		if (formulaValue === null) return null;

		if (rule.calculationMethod === 'custom') {
			total = formulaValue;
		} else if (rule.calculationMethod === 'range') {
			const inputs = rule.rangeTable?.input?.map(asFiniteNumber) ?? [];
			const outputs = rule.rangeTable?.output?.map(asFiniteNumber) ?? [];
			const rangeIndex = inputs.findLastIndex((input) => input !== null && formulaValue >= input);
			total = rangeIndex >= 0 ? (outputs[rangeIndex] ?? null) : null;
		} else {
			return null;
		}
	}
	if (total === null || !Number.isFinite(total)) return null;

	const decimalPlaces = asFiniteNumber(rule.roundingDecimalPlaces) ?? 0;
	const multiplier = Math.pow(10, decimalPlaces);
	if (rule.roundingMethod === 'round') total = Math.round(total * multiplier) / multiplier;
	if (rule.roundingMethod === 'floor') total = Math.floor(total * multiplier) / multiplier;
	if (rule.roundingMethod === 'ceil') total = Math.ceil(total * multiplier) / multiplier;
	return total;
}

function validateBudget(question: QuestionsResponse, response: unknown): ValidationResult {
	if (response == null) {
		return question.required ? invalid('required', m.validation_budget_required()) : valid();
	}
	if (
		!Array.isArray(response) ||
		!Array.isArray(question.options) ||
		question.options.length === 0
	) {
		return invalid('invalid_type', m.validation_budget_format());
	}
	if (response.length !== question.options.length || response.some((item) => !isRecord(item))) {
		return invalid('invalid_type', m.validation_budget_format());
	}

	const rules = question.options as BudgetRule[];
	const values = response as BudgetValue[];
	const calculationValues = rules.map((rule, index): BudgetCalculationValue | null => {
		const value = values[index];
		const price = asFiniteNumber(rule.isConstantPrice ? rule.defaultPrice : value.defaultPrice);
		const quantity = asFiniteNumber(
			rule.isConstantQuantity ? rule.defaultQuantity : value.defaultQuantity
		);
		return price === null || quantity === null ? null : { price, quantity };
	});
	if (calculationValues.some((value) => value === null)) {
		return invalid('invalid_number', m.validation_budget_values());
	}
	const numericValues = calculationValues as BudgetCalculationValue[];
	const totals: number[] = [];

	for (let index = 0; index < rules.length; index++) {
		const rule = rules[index];
		const value = values[index];
		const { price, quantity } = numericValues[index];
		const name = rule.name ?? String(index + 1);
		if (price < 0 || quantity < 0) {
			return invalid('invalid_number', m.validation_budget_item({ name }));
		}

		if (
			rule.isLimitPrice &&
			(price < (asFiniteNumber(rule.minPrice) ?? 0) ||
				price > (asFiniteNumber(rule.maxPrice) ?? Number.POSITIVE_INFINITY))
		) {
			return invalid(
				'price_range',
				m.validation_budget_price({ name })
			);
		}
		if (
			rule.isLimitQuantity &&
			(quantity < (asFiniteNumber(rule.minQuantity) ?? 0) ||
				quantity > (asFiniteNumber(rule.maxQuantity) ?? Number.POSITIVE_INFINITY))
		) {
			return invalid(
				'quantity_range',
				m.validation_budget_quantity({ name })
			);
		}

		const itemTotal = calculateBudgetItem(rule, numericValues[index], numericValues);
		if (itemTotal === null) {
			return invalid(
				'calculation_error',
				m.validation_budget_calculation({ name })
			);
		}
		if (
			rule.isLimitTotal &&
			(itemTotal < (asFiniteNumber(rule.minTotal) ?? 0) ||
				itemTotal > (asFiniteNumber(rule.maxTotal) ?? Number.POSITIVE_INFINITY))
		) {
			return invalid(
				'total_range',
				m.validation_budget_total({ name })
			);
		}
		if (rule.requestExplaination && itemTotal > 0 && isBlank(value.explaination)) {
			return invalid(
				'explanation_required',
				m.validation_budget_explanation({ name })
			);
		}
		totals.push(itemTotal);
	}

	const total = totals.reduce((sum, itemTotal) => sum + itemTotal, 0);
	if (total === 0) {
		return question.required ? invalid('zero_total', m.validation_budget_zero()) : valid();
	}

	const minFinalTotal = asFiniteNumber(rules[0].minFinalTotal) ?? 0;
	const maxFinalTotal = asFiniteNumber(rules[0].maxFinalTotal) ?? Number.POSITIVE_INFINITY;
	if (total < minFinalTotal || total > maxFinalTotal) {
		return invalid(
			'final_total_range',
			m.validation_budget_final_total({ min: minFinalTotal, max: maxFinalTotal })
		);
	}
	return valid();
}

export function validateAnswer(
	question: QuestionsResponse | undefined,
	response: unknown
): ValidationResult {
	if (!question) return invalid('missing_question', m.validation_missing_question());

	switch (question.type) {
		case 'info':
			return valid();
		case 'shortText':
		case 'longText':
			return validateText(question, response, undefined, undefined, true);
		case 'email':
			return validateText(question, response, emailRegex, m.validation_email());
		case 'phone':
			return validateText(question, response, phoneRegex, m.validation_phone());
		case 'radio':
			return validateRadio(question, response);
		case 'checkbox':
			return validateCheckbox(question, response);
		case 'member':
			if (isMemberOptionsV2(question.options)) {
				const result = validateMemberAnswer(
					question.options,
					response,
					question.required,
					getLocale()
				);
				return result.valid
					? valid()
					: invalid(
							result.error?.code ?? 'invalid_member',
							result.error?.message ?? m.validation_member()
						);
			}
			return validateCountedArray(question, response, 'member');
		case 'activity': {
			if (isActivityOptionsV2(question.options)) {
				const result = validateActivityAnswer(
					question.options,
					response,
					question.required,
					getLocale()
				);
				return result.valid
					? valid()
					: invalid(
							result.error?.code ?? 'invalid_activity',
							result.error?.message ?? m.validation_activity()
						);
			}
			const result = validateCountedArray(question, response, 'activity');
			if (!result.valid || !Array.isArray(response)) return result;
			const limits = getActivityDateLimits(question.options);
			if (!limits.minDate && !limits.maxDate) return result;
			for (const row of response) {
				const date = validateActivityDate(isRecord(row) ? row.date : undefined, limits, getLocale());
				if (date.error) return invalid(date.error.code, date.error.message);
			}
			return result;
		}
		case 'file':
			return validateFiles(question, response);
		case 'budget':
			return validateBudget(question, response);
		default:
			return invalid('unsupported_question_type', m.validation_unsupported());
	}
}

export function isAnswerApplicable(answer: ExpandedResponse, answers: ExpandedResponse[]): boolean {
	const question = answer.expand?.question;
	return question ? shouldShowConditionalQuestion(question, answers) : false;
}

export function isAnswerEffectivelyValid(
	answer: ExpandedResponse,
	answers: ExpandedResponse[]
): boolean {
	if (!isAnswerApplicable(answer, answers)) return true;
	return validateAnswer(answer.expand?.question, answer.response).valid;
}

export function validateApplicationAnswers(
	answers: ExpandedResponse[]
): ApplicationValidationResult {
	const invalidAnswers = answers.flatMap((answer, index): InvalidAnswer[] => {
		if (!isAnswerApplicable(answer, answers)) return [];

		const question = answer.expand?.question;
		const result = validateAnswer(question, answer.response);
		if (result.valid) return [];

		return [
			{
				answerId: answer.id,
				questionId: question?.id ?? '',
				index,
				code: result.code,
				message: result.message
			}
		];
	});

	return {
		valid: invalidAnswers.length === 0,
		invalidAnswers
	};
}

export function normalizeAnswerResponse(question: QuestionsResponse, response: unknown): unknown {
	if (question.type === 'member' && isMemberOptionsV2(question.options)) {
		return normalizeMemberAnswer(question.options, response);
	}
	if (question.type === 'activity' && isActivityOptionsV2(question.options)) {
		return normalizeActivityAnswer(question.options, response);
	}
	if (question.type !== 'budget' || !Array.isArray(question.options) || !Array.isArray(response)) {
		return response;
	}

	return question.options.map((rule, index) => {
		const normalizedRule = structuredClone(rule) as UnknownRecord;
		const value = isRecord(response[index]) ? response[index] : {};
		normalizedRule.defaultPrice =
			normalizedRule.isConstantPrice === true ? normalizedRule.defaultPrice : value.defaultPrice;
		normalizedRule.defaultQuantity =
			normalizedRule.isConstantQuantity === true
				? normalizedRule.defaultQuantity
				: value.defaultQuantity;
		normalizedRule.explaination = typeof value.explaination === 'string' ? value.explaination : '';
		return normalizedRule;
	});
}
