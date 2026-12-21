import { base } from '$lib/base-path';
import { DataError, deleteRecord, getRecord, saveRecord, transaction } from '@repo/db';
import {
	addFileGroup,
	commitFiles,
	deleteFileBytes,
	findFile,
	removeFile,
	stageFiles
} from '@repo/db/files';
import { fail, redirect, isRedirect, error, isHttpError } from '@sveltejs/kit';
import { isDraftRowList, isDraftSaveType } from './draft-save';
import type { ExpandedApplication } from './types.js';
import type { Actions, ServerLoad } from '@sveltejs/kit';
import { PUBLIC_ACME } from '$app/env/public';
import { generateApplicationSummaryEmail } from '$lib/emails/application-summary';
import {
	isAnswerApplicable,
	normalizeAnswerResponse,
	validateAnswer,
	validateApplicationAnswers
} from './answer-validation.js';

function checkFileAccess(applicationId: string, owner: string) {
	const application = getRecord<ExpandedApplication>('applications', applicationId, {
		include: 'event,response'
	});
	if (application.responder !== owner) throw error(403, 'Access denied');
	if (
		!['draft', 'editsRequested'].includes(application.status) ||
		application.expand.event.status !== 'active'
	) {
		throw error(409, 'This application can no longer be edited');
	}
	return application;
}

function validateFileReferences(applicationId: string, userId: string, response: unknown): boolean {
	if (!Array.isArray(response)) return false;

	try {
		for (const item of response) {
			if (
				typeof item !== 'object' ||
				item === null ||
				typeof item.recordId !== 'string' ||
				typeof item.collectionId !== 'string' ||
				!Array.isArray(item.files)
			) {
				return false;
			}

			const fileRecord = getRecord('files', item.recordId);
			const filenames = item.files as unknown[];
			if (
				fileRecord.user !== userId ||
				fileRecord.collectionId !== item.collectionId ||
				filenames.some(
					(file) =>
						typeof file !== 'string' ||
						findFile(item.recordId, file)?.group.application !== applicationId
				)
			) {
				return false;
			}
		}
		return true;
	} catch {
		return false;
	}
}

export const load: ServerLoad = async ({ params, locals }) => {
	if (!params.id) {
		throw error(400, 'Invalid application ID');
	}

	if (!locals.user) {
		throw error(401, 'Unauthorized');
	}

	try {
		const application = getRecord('applications', params.id, {
			include: 'event,response,response.question'
		}) as ExpandedApplication;

		// Check if user has access to this application
		if (application.responder !== locals.user.id) {
			throw error(403, 'Access denied');
		}

		if (application.status === 'trashed') {
			throw error(404, 'Application not found');
		}

		return {
			application: { id: application.id, status: application.status, expand: application.expand }
		};
	} catch (err) {
		if (isHttpError(err)) throw err;
		if (err instanceof DataError) error(err.status, err.message);
		if (err instanceof Error) {
			throw error(500, err.message);
		}
		throw error(500, 'Failed to load application');
	}
};

export const actions: Actions = {
	async createFiles({ request, params, locals }) {
		if (!locals.user) {
			return fail(401, { message: 'Unauthorized' });
		}

		if (!params.id) {
			return fail(400, { message: 'Invalid application ID' });
		}

		try {
			const application = getRecord('applications', params.id);
			if (application.responder !== locals.user.id) {
				return fail(403, { message: 'Access denied' });
			}
			if (application.status === 'trashed') {
				return fail(404, { message: 'Application not found' });
			}

			const formData = await request.formData();
			const files = formData.getAll('files') as File[];

			if (files.length === 0) {
				return fail(400, { message: 'No files provided' });
			}

			const staged = await stageFiles(files, 'attachment');
			const owner = locals.user.id;
			const responses = commitFiles(staged, () => {
				checkFileAccess(params.id!, owner);
				return staged.map((file) =>
					addFileGroup({ kind: 'attachment', application: params.id, owner }, [file])
				);
			});

			return {
				success: true,
				files: responses
			};
		} catch (err) {
			if (err instanceof Error) {
				return fail(400, { message: err.message });
			}
			return fail(400, { message: 'Failed to create files' });
		}
	},

	async removeFile({ request, params, locals }) {
		if (!locals.user) {
			return fail(401, { message: 'Unauthorized' });
		}

		if (!params.id) {
			return fail(400, { message: 'Invalid application ID' });
		}

		try {
			const application = getRecord('applications', params.id);
			if (application.responder !== locals.user.id) {
				return fail(403, { message: 'Access denied' });
			}
			if (application.status === 'trashed') {
				return fail(404, { message: 'Application not found' });
			}

			const formData = await request.formData();
			const fileId = formData.get('fileId')?.toString();
			const fileName = formData.get('fileName')?.toString();

			if (!fileId || !fileName) {
				return fail(400, { message: 'File ID and name are required' });
			}

			const owner = locals.user.id;
			const record = transaction(() => {
				const editable = checkFileAccess(params.id!, owner);
				const entry = findFile(fileId, fileName);
				if (entry?.group.owner !== owner || entry.group.application !== params.id) {
					throw error(403, 'Access denied');
				}
				if (
					editable.status === 'editsRequested' &&
					editable.expand.response.some(
						(answer) =>
							answer.status !== 'edit' &&
							Array.isArray(answer.response) &&
							answer.response.some(
								(ref) =>
									ref?.recordId === fileId &&
									Array.isArray(ref.files) &&
									ref.files.includes(fileName)
							)
					)
				)
					throw error(403, 'This attachment was not requested for editing');
				removeFile(fileName);
				return getRecord('files', fileId);
			});
			deleteFileBytes(fileName);

			return {
				success: true,
				record
			};
		} catch (err) {
			if (err instanceof Error) {
				return fail(400, { message: err.message });
			}
			return fail(400, { message: 'Failed to remove file' });
		}
	},
	async updateAnswer({ request, params, locals }) {
		if (!params.id) {
			return fail(400, { message: 'Invalid application ID' });
		}

		if (!locals.user) {
			return fail(401, { message: 'Unauthorized' });
		}

		try {
			const formData = await request.formData();
			const answerId = formData.get('answerId')?.toString();
			const answerString = formData.get('answer')?.toString();
			const isDraftSave = formData.get('draft') === '1';

			if (!answerId) {
				return fail(400, { message: 'Answer ID is required' });
			}

			if (!answerString) {
				return fail(400, { message: 'Answer is required' });
			}

			// Parse the JSON answer
			let answer;
			try {
				answer = JSON.parse(answerString);
			} catch {
				return fail(400, { message: 'Invalid answer format' });
			}

			return transaction(() => {
				const application = getRecord<ExpandedApplication>('applications', params.id!, {
					include: 'event,response,response.question'
				});
				if (application.responder !== locals.user?.id) {
					return fail(403, { message: 'Access denied' });
				}
				if (application.status === 'trashed') {
					return fail(404, { message: 'Application not found' });
				}
				if (!['draft', 'editsRequested'].includes(application.status)) {
					return fail(409, { message: 'This application can no longer be edited' });
				}
				if (application.expand?.event.status !== 'active') {
					return fail(409, { message: 'This event is not accepting application updates' });
				}

				const storedAnswer = application.expand?.response?.find(
					(applicationAnswer) => applicationAnswer.id === answerId
				);
				if (!storedAnswer || storedAnswer.application !== application.id) {
					return fail(400, { message: 'Answer does not belong to this application' });
				}
				if (application.status === 'editsRequested' && storedAnswer.status !== 'edit') {
					return fail(403, { message: 'This answer was not requested for editing' });
				}

				const question = storedAnswer.expand?.question;
				if (
					!question ||
					!application.expand?.response ||
					!isAnswerApplicable(storedAnswer, application.expand.response)
				) {
					return fail(409, { message: 'This question is not applicable to this application' });
				}
				const validation = validateAnswer(question, answer);
				// Row lists may be saved incomplete as drafts; submit re-validates every answer.
				const allowIncompleteDraft =
					isDraftSave &&
					application.status === 'draft' &&
					isDraftSaveType(question.type) &&
					isDraftRowList(answer);
				if (!validation.valid && !allowIncompleteDraft) {
					return fail(422, {
						message: validation.message,
						invalidAnswers: [
							{
								answerId: storedAnswer.id,
								questionId: question?.id ?? '',
								code: validation.code,
								message: validation.message
							}
						]
					});
				}
				if (
					question?.type === 'file' &&
					!validateFileReferences(application.id, locals.user!.id, answer)
				) {
					return fail(422, {
						message: 'One or more file references are invalid',
						invalidAnswers: [
							{
								answerId: storedAnswer.id,
								questionId: question.id,
								code: 'invalid_file_reference',
								message: 'One or more file references are invalid'
							}
						]
					});
				}

				const normalizedAnswer = question ? normalizeAnswerResponse(question, answer) : answer;

				saveRecord('answers', { response: normalizedAnswer, valid: validation.valid }, answerId);
				const updatedAnswer = getRecord('answers', answerId, { include: 'question' });

				return {
					success: true,
					answer: updatedAnswer
				};
			});
		} catch (err) {
			if (err instanceof Error) {
				return fail(400, { message: err.message });
			}
			return fail(400, { message: 'Failed to update answer' });
		}
	},

	async submit({ params, locals }) {
		if (!params.id) {
			return fail(400, { message: 'Invalid application ID' });
		}

		try {
			if (!locals.user) {
				return fail(401, { message: 'Unauthorized' });
			}

			const user = locals.user;
			const result = transaction(() => {
				const application = getRecord<ExpandedApplication>('applications', params.id!, {
					include: 'event,response,response.question'
				});

				if (application.responder !== user.id) {
					return fail(403, { message: 'Access denied' });
				}

				if (application.status === 'trashed') {
					return fail(404, { message: 'Application not found' });
				}
				if (['submitted', 'resubmitted'].includes(application.status)) {
					return redirect(303, base + '/');
				}

				if (application.expand?.event.status != 'active') {
					return fail(400, { message: 'Event has been archived' });
				}

				if (!application.expand?.response) {
					return fail(400, { message: 'Responses could not be fetched' });
				}

				if (!['draft', 'editsRequested'].includes(application.status)) {
					return fail(400, { message: 'Invalid application status' });
				}

				const responses = application.expand.response;
				const validation = validateApplicationAnswers(responses);

				for (let index = 0; index < responses.length; index++) {
					const answer = responses[index];
					if (
						answer.expand?.question?.type === 'file' &&
						isAnswerApplicable(answer, responses) &&
						validateAnswer(answer.expand.question, answer.response).valid &&
						!validateFileReferences(application.id, user.id, answer.response)
					) {
						validation.invalidAnswers.push({
							answerId: answer.id,
							questionId: answer.expand.question.id,
							index,
							code: 'invalid_file_reference',
							message: 'One or more file references are invalid'
						});
					}
				}

				if (validation.invalidAnswers.length > 0) {
					return fail(422, {
						message: 'Please correct the highlighted response before submitting',
						invalidAnswers: validation.invalidAnswers
					});
				}

				saveRecord(
					'applications',
					{
						status: application.status == 'editsRequested' ? 'resubmitted' : 'submitted',
						submissionTime: new Date().toISOString()
					},
					params.id!
				);

				return application;
			});
			if (!('id' in result)) return result;
			const application = result;

			// Send confirmation email to the user
			const emailHtml = generateApplicationSummaryEmail(application);
			const eventName = application.expand?.event?.name || 'Event';

			try {
				const emailResult =
					!user.disableNotify &&
					user.email &&
					(await locals.rs?.emails.send({
						from: `${PUBLIC_ACME} <notification@mail.nthumods.com>`,
						to: [locals.user.email],
						subject: `Application Submitted - ${eventName}`,
						html: emailHtml
					}));
				if (emailResult && emailResult.error) {
					console.error('Application confirmation email failed', {
						applicationId: application.id,
						error: emailResult.error
					});
				}
			} catch (emailError) {
				console.error('Application confirmation email failed', {
					applicationId: application.id,
					error: emailError
				});
			}

			return redirect(303, base + '/');
		} catch (err) {
			if (isRedirect(err)) {
				return redirect(err.status, err.location);
			}

			if (err instanceof Error) {
				return fail(400, {
					message: err.message
				});
			} else {
				return fail(400, {
					message: 'An unknown error occurred'
				});
			}
		}
	},

	async delete({ params, locals }) {
		if (!params.id) {
			return fail(400, { message: 'Invalid application ID' });
		}

		try {
			const result = transaction(() => {
				const application = getRecord<ExpandedApplication>('applications', params.id!, {
					include: 'response,response.question'
				});

				if (!locals.user || application.responder !== locals.user.id) {
					return fail(400, { message: 'Invalid user' });
				}

				if (application.status === 'trashed') {
					return fail(404, { message: 'Application not found' });
				}

				if (!application.expand?.response) {
					return fail(400, { message: 'Responses could not be fetched' });
				}

				if (!['draft'].includes(application.status)) {
					return fail(400, { message: 'Invalid application status' });
				}

				deleteRecord('applications', params.id!);

				return true;
			});
			if (result === true) redirect(303, base + '/');
			return result;
		} catch (err) {
			if (isRedirect(err)) {
				return redirect(err.status, err.location);
			}

			if (err instanceof Error) {
				return fail(400, {
					message: err.message
				});
			} else {
				return fail(400, {
					message: 'An unknown error occurred'
				});
			}
		}
	},

	async withdraw({ params, locals }) {
		if (!params.id) {
			return fail(400, { message: 'Invalid application ID' });
		}

		try {
			const result = transaction(() => {
				const application = getRecord('applications', params.id!);

				if (!locals.user || application.responder !== locals.user.id) {
					return fail(400, { message: 'Invalid user' });
				}

				if (application.status === 'trashed') {
					return fail(404, { message: 'Application not found' });
				}

				if (
					!['submitted', 'resubmitted'].includes(application.status) ||
					!getRecord('events', application.event).canWithdraw
				) {
					return fail(400, { message: 'Invalid application status' });
				}

				saveRecord(
					'applications',
					{
						status: 'withdrawn'
					},
					params.id!
				);

				return true;
			});
			if (result === true) redirect(303, base + '/');
			return result;
		} catch (err) {
			if (isRedirect(err)) {
				return redirect(err.status, err.location);
			}

			if (err instanceof Error) {
				return fail(400, {
					message: err.message
				});
			} else {
				return fail(400, {
					message: 'An unknown error occurred'
				});
			}
		}
	}
};
