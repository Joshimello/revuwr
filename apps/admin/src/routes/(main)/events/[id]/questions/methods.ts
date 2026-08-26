import type { EventsResponse, QuestionsResponse } from '$lib/pocketbase/pocketbase-types';
import { pb } from '$lib/pocketbase/client';
import { toast } from 'svelte-sonner';
import { invalidateAll } from '$app/navigation';
import * as m from '$lib/paraglide/messages.js';
import {
	activityStructureFingerprint,
	createActivityPreset,
	createMemberPreset,
	isActivityOptionsV2,
	isMemberOptionsV2,
	memberStructureFingerprint,
	validateActivitySchema,
	validateMemberSchema,
	type ActivityQuestionOptionsV2,
	type MemberQuestionOptionsV2
} from '@repo/form-schema';

type ExpandedEvent = EventsResponse<
	Record<string, unknown>,
	{
		questions: QuestionsResponse[];
	}
>;

const localizeQuestionSchemaError = (error: string) => {
	const messages: Record<string, () => string> = {
		'Add at least one member column.': m.member_schema_at_least_one,
		'Member count must use non-negative whole numbers with maximum at least minimum.':
			m.member_schema_count,
		'Member column IDs must be unique.': m.member_schema_unique_ids,
		'Preset member columns must remain required.': m.member_schema_preset_required,
		'Custom member columns need a label.': m.member_schema_custom_label,
		'Dropdown member columns need at least one choice.': m.member_schema_dropdown_choice,
		'Dropdown choices need unique IDs and non-empty labels.': m.schema_dropdown_unique_choices,
		'Enable at least one activity column.': m.activity_schema_at_least_one,
		'Activity count must use non-negative whole numbers with maximum at least minimum.':
			m.activity_schema_count,
		'Activity column IDs must be unique.': m.activity_schema_unique_ids,
		'Activity column IDs cannot use the reserved session key.': m.activity_schema_reserved_id,
		'Custom activity columns need a label.': m.activity_schema_custom_label,
		'Dropdown activity columns need at least one choice.': m.activity_schema_dropdown_choice
	};

	return messages[error]?.() ?? error;
};

export const createNewPage = (eventId: string) => {
	const promise = new Promise<QuestionsResponse>((resolve, reject) => {
		(async () => {
			let question: QuestionsResponse | null = null;
			let currentQuestions: QuestionsResponse[] = [];

			try {
				// Fetch current event with questions to determine next page number
				const event = await pb.collection('events').getOne<ExpandedEvent>(eventId, {
					expand: 'questions'
				});
				currentQuestions = event.expand?.questions || [];

				question = await pb.collection('questions').create({
					type: 'info',
					count: 0,
					options: {},
					page:
						currentQuestions.length > 0 ? Math.max(...currentQuestions.map((i) => i.page)) + 1 : 1
				});
			} catch (err) {
				reject(err);
				return;
			}

			if (!question) {
				reject(new Error('Failed to create question'));
				return;
			}

			try {
				await pb
					.collection('events')
					.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
						'questions+': question.id
					});

				await invalidateAll();
				resolve(question);
			} catch (err) {
				await pb.collection('questions').delete(question.id);
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: m.adding_new_page(),
		success: () => {
			return m.page_added();
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};

export const addNewQuestion = (
	eventId: string,
	type: string,
	currentPage: string,
	index: number | null = null
) => {
	const promise = new Promise<QuestionsResponse>((resolve, reject) => {
		(async () => {
			let question: QuestionsResponse | null = null;

			try {
				question = await pb.collection('questions').create({
					type: type,
					count: 0,
					options:
						type === 'member'
							? createMemberPreset('student')
							: type === 'activity'
								? createActivityPreset('scheduled-session')
								: {},
					page: parseInt(currentPage)
				});
			} catch (err) {
				reject(err);
				return;
			}

			if (!question) {
				reject(new Error('Failed to create question'));
				return;
			}

			try {
				const event = await pb
					.collection('events')
					.getOne<ExpandedEvent>(eventId, { expand: 'questions' });

				if (event.questions.length > 0) {
					const questionsData = [...(event.expand?.questions || [])];
					const pages: Record<number, string[]> = {};
					questionsData.forEach((q) => {
						if (!pages[q.page]) pages[q.page] = [];
						pages[q.page].push(q.id);
					});

					if (index != null) pages[parseInt(currentPage)].splice(index + 1, 0, question.id);
					else pages[parseInt(currentPage)].push(question.id);

					const questionsIds = Object.values(pages).flat();

					await pb
						.collection('events')
						.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
							questions: questionsIds
						});
				} else {
					await pb
						.collection('events')
						.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
							'questions+': question.id
						});
				}

				await invalidateAll();
				resolve(question);
			} catch (err) {
				await pb.collection('questions').delete(question.id);
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: m.adding_new_question(),
		success: () => {
			return m.question_added();
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};

export const deleteQuestion = (questionId: string) => {
	const promise = new Promise<void>((resolve, reject) => {
		(async () => {
			try {
				await pb.collection('questions').delete(questionId);
				await invalidateAll();
				resolve();
			} catch (err) {
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: 'Deleting question...',
		success: () => {
			return 'Question deleted successfully';
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};

export const copyQuestion = (eventId: string, question: QuestionsResponse) => {
	const promise = new Promise<QuestionsResponse>((resolve, reject) => {
		(async () => {
			let copied: QuestionsResponse | null = null;

			try {
				copied = await pb.collection('questions').create({
					type: question.type,
					title: question.title,
					description: question.description,
					required: question.required,
					options: question.options,
					page: question.page,
					count: 0
				});
			} catch (err) {
				reject(err);
				return;
			}

			if (!copied) {
				reject(new Error('Failed to copy question'));
				return;
			}

			try {
				const event = await pb
					.collection('events')
					.getOne<ExpandedEvent>(eventId, { expand: 'questions' });

				const questionsData = [...(event.expand?.questions || [])];
				const pages: Record<number, string[]> = {};
				questionsData.forEach((q) => {
					if (!pages[q.page]) pages[q.page] = [];
					pages[q.page].push(q.id);
				});

				const index = pages[question.page].indexOf(question.id);
				pages[question.page].splice(index + 1, 0, copied.id);

				const questionsIds = Object.values(pages).flat();

				await pb
					.collection('events')
					.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
						questions: questionsIds
					});

				await invalidateAll();
				resolve(copied);
			} catch (err) {
				await pb.collection('questions').delete(copied.id);
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: 'Copying question...',
		success: () => {
			return 'Question copied successfully';
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};

export const saveQuestion = (question: QuestionsResponse) => {
	const promise = new Promise<void>((resolve, reject) => {
		(async () => {
			try {
				if (question.type === 'activity') {
					if (isActivityOptionsV2(question.options)) {
						const schemaError = validateActivitySchema(question.options);
						if (schemaError) throw new Error(localizeQuestionSchemaError(schemaError));
					}
					const [stored, answers] = await Promise.all([
						pb.collection('questions').getOne<QuestionsResponse>(question.id),
						pb.collection('answers').getList(1, 1, {
							filter: pb.filter('question = {:questionId}', { questionId: question.id })
						})
					]);
					if (answers.totalItems > 0) {
						const storedV2 = isActivityOptionsV2(stored.options);
						const nextV2 = isActivityOptionsV2(question.options);
						const storedOptions = storedV2 ? (stored.options as ActivityQuestionOptionsV2) : null;
						const nextOptions = nextV2 ? (question.options as ActivityQuestionOptionsV2) : null;
						const legacyStructureChanged =
							!storedV2 &&
							!nextV2 &&
							JSON.stringify({
								isControlCount: (stored.options as Record<string, unknown> | null)?.isControlCount,
								minCount: (stored.options as Record<string, unknown> | null)?.minCount,
								maxCount: (stored.options as Record<string, unknown> | null)?.maxCount
							}) !==
								JSON.stringify({
									isControlCount: (question.options as Record<string, unknown> | null)
										?.isControlCount,
									minCount: (question.options as Record<string, unknown> | null)?.minCount,
									maxCount: (question.options as Record<string, unknown> | null)?.maxCount
								});
						const structureChanged =
							storedV2 !== nextV2 ||
							legacyStructureChanged ||
							(storedOptions !== null &&
								nextOptions !== null &&
								activityStructureFingerprint(storedOptions) !==
									activityStructureFingerprint(nextOptions));
						if (structureChanged || stored.required !== question.required) {
							throw new Error(m.activity_field_in_use());
						}
					}
				}
				if (question.type === 'member') {
					if (isMemberOptionsV2(question.options)) {
						const schemaError = validateMemberSchema(question.options);
						if (schemaError) throw new Error(localizeQuestionSchemaError(schemaError));
					}
					const [stored, answers] = await Promise.all([
						pb.collection('questions').getOne<QuestionsResponse>(question.id),
						pb.collection('answers').getList(1, 1, {
							filter: pb.filter('question = {:questionId}', { questionId: question.id })
						})
					]);
					if (answers.totalItems > 0) {
						const storedV2 = isMemberOptionsV2(stored.options);
						const nextV2 = isMemberOptionsV2(question.options);
						const storedOptions = storedV2 ? (stored.options as MemberQuestionOptionsV2) : null;
						const nextOptions = nextV2 ? (question.options as MemberQuestionOptionsV2) : null;
						const legacyStructureChanged =
							!storedV2 &&
							!nextV2 &&
							JSON.stringify({
								isControlCount: (stored.options as Record<string, unknown> | null)?.isControlCount,
								minCount: (stored.options as Record<string, unknown> | null)?.minCount,
								maxCount: (stored.options as Record<string, unknown> | null)?.maxCount
							}) !==
								JSON.stringify({
									isControlCount: (question.options as Record<string, unknown> | null)
										?.isControlCount,
									minCount: (question.options as Record<string, unknown> | null)?.minCount,
									maxCount: (question.options as Record<string, unknown> | null)?.maxCount
								});
						const structureChanged =
							storedV2 !== nextV2 ||
							legacyStructureChanged ||
							(storedOptions !== null &&
								nextOptions !== null &&
								memberStructureFingerprint(storedOptions) !==
									memberStructureFingerprint(nextOptions));
						if (structureChanged || stored.required !== question.required) {
							throw new Error(m.member_field_in_use());
						}
					}
				}
				await pb.collection('questions').update(question.id, {
					title: question.title,
					description: question.description,
					options: question.options,
					required: question.required,
					conditional: question.conditional,
					conditionquestion: question.conditionquestion,
					conditionanswer: question.conditionanswer
				});
				await invalidateAll();
				resolve();
			} catch (err) {
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: 'Saving question...',
		success: () => {
			return 'Question saved successfully';
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};

export const moveQuestionUp = (eventId: string, question: QuestionsResponse, index: number) => {
	if (index === 0) return Promise.resolve();

	const promise = new Promise<void>((resolve, reject) => {
		(async () => {
			try {
				const event = await pb
					.collection('events')
					.getOne<ExpandedEvent>(eventId, { expand: 'questions' });

				if (event.questions.length > 0) {
					const questionsData = [...(event.expand?.questions || [])];
					const pages: Record<number, string[]> = {};
					questionsData.forEach((q) => {
						if (!pages[q.page]) pages[q.page] = [];
						pages[q.page].push(q.id);
					});

					const pageIndex = pages[question.page].indexOf(question.id);
					pages[question.page].splice(pageIndex, 1);
					pages[question.page].splice(pageIndex - 1, 0, question.id);

					const questionsIds = Object.values(pages).flat();

					await pb
						.collection('events')
						.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
							questions: questionsIds
						});
				} else {
					await pb
						.collection('events')
						.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
							'questions+': question.id
						});
				}
				await invalidateAll();
				resolve();
			} catch (err) {
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: 'Moving question...',
		success: () => {
			return 'Question moved successfully';
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};

export const moveQuestionDown = (eventId: string, question: QuestionsResponse) => {
	const promise = new Promise<void>((resolve, reject) => {
		(async () => {
			try {
				const event = await pb
					.collection('events')
					.getOne<ExpandedEvent>(eventId, { expand: 'questions' });

				if (event.questions.length > 0) {
					const questionsData = [...(event.expand?.questions || [])];
					const pages: Record<number, string[]> = {};
					questionsData.forEach((q) => {
						if (!pages[q.page]) pages[q.page] = [];
						pages[q.page].push(q.id);
					});

					const index = pages[question.page].indexOf(question.id);

					if (index === pages[question.page].length - 1) {
						resolve();
						return;
					}

					pages[question.page].splice(index, 1);
					pages[question.page].splice(index + 1, 0, question.id);

					const questionsIds = Object.values(pages).flat();

					await pb
						.collection('events')
						.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
							questions: questionsIds
						});
				} else {
					await pb
						.collection('events')
						.update<EventsResponse<{ questions: QuestionsResponse[] }>>(eventId, {
							'questions+': question.id
						});
				}
				await invalidateAll();
				resolve();
			} catch (err) {
				reject(err);
			}
		})();
	});

	toast.promise(promise, {
		loading: 'Moving question...',
		success: () => {
			return 'Question moved successfully';
		},
		error: (err) => {
			if (err instanceof Error) {
				return err.message;
			}
			return m.error_occurred();
		}
	});

	return promise;
};
