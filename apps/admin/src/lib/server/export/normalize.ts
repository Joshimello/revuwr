import type {
	NormalizedApplicationExport,
	NormalizedBudgetRow,
	NormalizedExportAnswer,
	NormalizedExportApplication,
	NormalizedExportQuestion,
	ApplicationExportRequest
} from '$lib/export/types';
import type {
	AnswersResponse,
	ApplicationsResponse,
	EventsResponse,
	QuestionsResponse,
	UsersResponse
} from '@repo/db/types';
import { getAnswerDisplayState, stripHtml, type ExpandedAnswer } from '$lib/response-display';
import { calculateBudgetValues, getResponseRepresentation } from '$lib/response-repr';
import { getExportLabels } from './labels';
import {
	getActivityDisplayValue,
	getActivityFieldLabel,
	getActivityRowNumberLabel,
	getMemberDisplayValue,
	getMemberFieldLabel,
	getVisibleMemberFields,
	isActivityOptionsV2,
	isMemberOptionsV2
} from '@repo/form-schema';

export type ExportQuestion = QuestionsResponse<Record<string, unknown>, Record<string, unknown>>;
export type ExportAnswer = AnswersResponse<
	unknown,
	{
		question: ExportQuestion;
	}
>;
export type ExportApplication = ApplicationsResponse<{
	event: EventsResponse;
	responder: UsersResponse;
	response: ExportAnswer[];
}>;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
	if (value === null || value === undefined) return '';
	return String(value);
}

function formatObjectRows(value: unknown): string {
	if (!Array.isArray(value)) return '';

	return value
		.map((row, index) => {
			if (!isRecord(row)) return `${index + 1}. ${asString(row)}`;
			const values = Object.entries(row)
				.filter(([, item]) => item !== '' && item !== null && item !== undefined)
				.map(([key, item]) => `${humanizeKey(key)}: ${asString(item)}`);
			return `${index + 1}. ${values.join(' | ')}`;
		})
		.join('\n');
}

function getTableRows(value: unknown, keys: string[]): Record<string, string>[] {
	if (!Array.isArray(value)) return [];

	return value
		.filter(isRecord)
		.map((row) => Object.fromEntries(keys.map((key) => [key, asString(row[key])])));
}

function getCountryName(value: string, locale: ApplicationExportRequest['locale']): string {
	const countryCode = value.trim().toUpperCase();
	if (!/^[A-Z]{2}$/.test(countryCode)) return value;

	try {
		const displayNames = new Intl.DisplayNames([locale === 'zh-tw' ? 'zh-TW' : 'en'], {
			type: 'region'
		});
		return displayNames.of(countryCode) || value;
	} catch {
		return value;
	}
}

function humanizeKey(value: string): string {
	return value
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replaceAll('_', ' ')
		.replace(/^./, (character) => character.toUpperCase());
}

function formatBudget(
	answer: ExportAnswer,
	totalLabel: string
): { detail: string; total: number | 'ERROR'; rows: NormalizedBudgetRow[] } {
	const rows = Array.isArray(answer.response)
		? answer.response
		: isRecord(answer.response)
			? Object.values(answer.response)
			: [];

	const calculation = calculateBudgetValues(answer.response);
	const budgetRows = rows.map((row, index): NormalizedBudgetRow => {
		if (!isRecord(row)) {
			return {
				name: asString(row) || `${index + 1}`,
				price: 0,
				quantity: 0,
				calculated: calculation.items[index] ?? 'ERROR',
				explanation: ''
			};
		}
		const price = Number(row.defaultPrice || 0);
		const quantity = Number(row.defaultQuantity || 0);
		return {
			name: asString(row.name) || `${index + 1}`,
			price: Number.isFinite(price) ? price : 0,
			quantity: Number.isFinite(quantity) ? quantity : 0,
			calculated: calculation.items[index] ?? 'ERROR',
			explanation: asString(row.explaination || row.explanation)
		};
	});
	const detail = budgetRows
		.map((row, index) => {
			const result = `${index + 1}. ${row.name} | ${row.price} x ${row.quantity} = ${row.calculated}`;
			return row.explanation ? `${result} | ${row.explanation}` : result;
		})
		.join('\n');

	return {
		detail: [detail, `${totalLabel}: ${calculation.total}`].filter(Boolean).join('\n'),
		total: calculation.total,
		rows: budgetRows
	};
}

type ResolveFile = (
	recordId: string,
	fileId: string,
	applicationId: string
) => { name: string; url: string } | undefined;

function getFileLinks(response: unknown, applicationId: string, resolveFile?: ResolveFile) {
	if (!Array.isArray(response) || !resolveFile) return [];

	return response.flatMap((record) => {
		if (!isRecord(record) || !Array.isArray(record.files)) return [];
		return record.files.flatMap(
			(file) => resolveFile(asString(record.recordId), asString(file), applicationId) ?? []
		);
	});
}

function formatAnswer(
	answer: ExportAnswer,
	allAnswers: ExportAnswer[],
	locale: ApplicationExportRequest['locale'],
	resolveFile?: ResolveFile
): NormalizedExportAnswer {
	const labels = getExportLabels(locale);
	const state = getAnswerDisplayState(answer as ExpandedAnswer, allAnswers as ExpandedAnswer[]);

	if (state === 'not-applicable') return { value: labels.notApplicable, files: [] };
	if (state === 'missing-required') return { value: labels.missingRequired, files: [] };
	if (state === 'unanswered-optional') return { value: labels.notAnswered, files: [] };

	const question = answer.expand?.question;
	if (!question) return { value: '', files: [] };

	if (question.type === 'file') {
		const files = getFileLinks(answer.response, answer.application, resolveFile);
		return { value: files.map((file) => file.name).join('\n'), files };
	}

	if (question.type === 'member' || question.type === 'activity') {
		if (question.type === 'member' && isMemberOptionsV2(question.options)) {
			const memberOptions = question.options;
			const memberLocale = locale === 'zh-tw' ? 'zh-tw' : 'en';
			const tableRows = Array.isArray(answer.response)
				? answer.response.filter(isRecord).map((row) =>
						Object.fromEntries(
							getVisibleMemberFields(memberOptions).map((field) => {
								let value = getMemberDisplayValue(field, row[field.id], memberLocale);
								if (field.type === 'country') value = getCountryName(value, locale);
								return [field.id, value];
							})
						)
					)
				: [];
			return {
				value: tableRows
					.map(
						(row, index) =>
							`${index + 1}. ${getVisibleMemberFields(memberOptions)
								.map(
									(field) =>
										`${getMemberFieldLabel(field, memberOptions.memberType, memberLocale)}: ${row[field.id] ?? ''}`
								)
								.join(' | ')}`
					)
					.join('\n'),
				files: [],
				tableRows
			};
		}
		if (question.type === 'activity' && isActivityOptionsV2(question.options)) {
			const activityOptions = question.options;
			const activityLocale = locale === 'zh-tw' ? 'zh-tw' : 'en';
			const fields = activityOptions.fields.filter((field) => field.enabled);
			const tableRows = Array.isArray(answer.response)
				? answer.response.filter(isRecord).map((row, index) => ({
						...(activityOptions.showRowNumber ? { __sequence: index + 1 } : {}),
						...Object.fromEntries(
							fields.map((field) => [
								field.id,
								getActivityDisplayValue(field, row[field.id], activityLocale)
							])
						)
					}))
				: [];
			return {
				value: tableRows
					.map((row, index) =>
						[
							...(activityOptions.showRowNumber
								? [`${getActivityRowNumberLabel(activityOptions, activityLocale)}: ${index + 1}`]
								: []),
							...fields.map(
								(field) =>
									`${getActivityFieldLabel(field, activityLocale)}: ${(row as Record<string, unknown>)[field.id] ?? ''}`
							)
						].join(' | ')
					)
					.join('\n'),
				files: [],
				tableRows
			};
		}
		const keys =
			question.type === 'member'
				? ['name', 'username', 'email', 'phone', 'department', 'country']
				: ['date', 'startTime', 'endTime', 'topic', 'form', 'location', 'note'];
		const tableRows = getTableRows(answer.response, keys);
		if (question.type === 'member') {
			for (const row of tableRows) {
				row.country = getCountryName(row.country, locale);
			}
		}
		return {
			value: formatObjectRows(answer.response),
			files: [],
			tableRows
		};
	}

	if (question.type === 'budget') {
		const budget = formatBudget(answer, labels.total);
		return {
			value: budget.detail,
			compactValue: budget.total,
			files: [],
			budgetRows: budget.rows
		};
	}

	return { value: getResponseRepresentation(answer), files: [] };
}

function toDate(value: string | undefined): Date | null {
	if (!value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

export function sanitizeFilename(value: string, fallback = 'export'): string {
	const sanitized = value
		.normalize('NFKC')
		.replace(/[<>:"/\\|?*]/g, '-')
		.split('')
		.map((character) => (character.charCodeAt(0) <= 31 ? '-' : character))
		.join('')
		.replace(/\s+/g, ' ')
		.replace(/[.\s]+$/g, '')
		.trim()
		.slice(0, 120);
	return sanitized || fallback;
}

export function normalizeApplicationExport(
	request: ApplicationExportRequest,
	event: EventsResponse,
	questions: ExportQuestion[],
	applications: ExportApplication[],
	resolveFile?: ResolveFile
): NormalizedApplicationExport {
	const labels = getExportLabels(request.locale);
	const selectedQuestionIds = new Set(request.fields.questionIds);
	const normalizedQuestions: NormalizedExportQuestion[] = questions
		.filter((question) => selectedQuestionIds.has(question.id) && question.type !== 'info')
		.sort((first, second) => first.page - second.page || first.count - second.count)
		.map((question, index) => {
			const memberOptions = isMemberOptionsV2(question.options) ? question.options : null;
			const activityOptions = isActivityOptionsV2(question.options) ? question.options : null;
			return {
				id: question.id,
				label: `${labels.question} ${index + 1} - ${stripHtml(question.title) || question.id}`,
				title: stripHtml(question.title) || question.id,
				type: question.type,
				page: question.page || 1,
				count: question.count || index + 1,
				required: question.required,
				tableColumns:
					question.type === 'member' && memberOptions
						? getVisibleMemberFields(memberOptions).map((field) => ({
								key: field.id,
								label: getMemberFieldLabel(
									field,
									memberOptions.memberType,
									request.locale === 'zh-tw' ? 'zh-tw' : 'en'
								)
							}))
						: question.type === 'activity' && activityOptions
							? [
									...(activityOptions.showRowNumber
										? [
												{
													key: '__sequence',
													label: getActivityRowNumberLabel(
														activityOptions,
														request.locale === 'zh-tw' ? 'zh-tw' : 'en'
													),
													type: 'rowNumber'
												}
											]
										: []),
									...activityOptions.fields
										.filter((field) => field.enabled)
										.map((field) => ({
											key: field.id,
											label: getActivityFieldLabel(
												field,
												request.locale === 'zh-tw' ? 'zh-tw' : 'en'
											),
											type: field.type
										}))
								]
							: undefined
			};
		});

	const normalizedApplications: NormalizedExportApplication[] = applications.map((application) => {
		const responder = application.expand?.responder;
		const answers = application.expand?.response || [];
		const answerByQuestion = new Map(answers.map((answer) => [answer.question, answer]));
		const serial = application.serial
			? `${event.responsePrefix}${application.serial.toString().padStart(3, '0')}`
			: '';
		const applicantName = responder?.name || responder?.nameEn || responder?.username || '';

		const normalizedAnswers = Object.fromEntries(
			normalizedQuestions.map((question) => {
				const sourceQuestion = questions.find((item) => item.id === question.id)!;
				const answer =
					answerByQuestion.get(question.id) ||
					({
						application: application.id,
						comment: '',
						created: '',
						expand: { question: sourceQuestion },
						id: '',
						question: question.id,
						response: null,
						status: '',
						updated: '',
						valid: false
					} as ExportAnswer);
				if (!answer.expand?.question) {
					answer.expand = { question: sourceQuestion };
				}
				return [question.id, formatAnswer(answer, answers, request.locale, resolveFile)];
			})
		);

		return {
			id: application.id,
			filenameBase: sanitizeFilename(
				[serial || application.id, applicantName].filter(Boolean).join(' - '),
				application.id
			),
			application: {
				eventName: event.name,
				serial: serial || application.id,
				status: labels.statuses[application.status] || application.status,
				created: toDate(application.created),
				submissionTime: toDate(application.submissionTime),
				updated: toDate(application.updated),
				internalId: application.id,
				adminNote: application.adminNote
			},
			applicant: {
				username: responder?.username || '',
				name: responder?.name || '',
				nameEn: responder?.nameEn || '',
				email: responder?.email || '',
				phone: responder?.phone || '',
				occupation: responder?.occupation || '',
				college: responder?.department || '',
				department: responder?.dept || '',
				year: responder?.year || '',
				country: responder?.country || '',
				birthday: toDate(responder?.birthday),
				guestVerification: responder?.guestEvent
					? request.locale === 'zh-tw'
						? '未經校務系統驗證'
						: 'Not school-verified'
					: '',
				guestUnit: responder?.guestUnit || '',
				guestCourse: responder?.guestCourse || '',
				internalId: responder?.id || ''
			},
			answers: normalizedAnswers
		};
	});

	return {
		eventId: event.id,
		eventName: event.name,
		locale: request.locale,
		questions: normalizedQuestions,
		applications: normalizedApplications
	};
}
