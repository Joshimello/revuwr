import type { ApplicationExportRequest } from '$lib/export/types';
import { getRecord, listRecords } from '@repo/db';
import { findFile } from '@repo/db/files';
import type { EventsResponse } from '@repo/db/types';
import {
	normalizeApplicationExport,
	type ExportApplication,
	type ExportQuestion
} from './normalize';

export class ExportRequestError extends Error {
	constructor(
		message: string,
		public status = 400
	) {
		super(message);
	}
}

type ExpandedEvent = EventsResponse<
	unknown,
	{
		questions: ExportQuestion[];
	}
>;

export async function loadApplicationExport(
	request: ApplicationExportRequest,
	downloadBase: string
) {
	const event = getRecord<ExpandedEvent>('events', request.eventId, {
		include: 'questions'
	});
	const questions = [...(event.expand?.questions || [])].sort(
		(first, second) => first.page - second.page || first.count - second.count
	);
	const exportableQuestionIds = new Set(
		questions.filter((question) => question.type !== 'info').map((question) => question.id)
	);
	const invalidQuestionIds = request.fields.questionIds.filter(
		(questionId) => !exportableQuestionIds.has(questionId)
	);

	if (invalidQuestionIds.length > 0) {
		throw new ExportRequestError('One or more selected questions do not belong to this event');
	}

	const records = listRecords<ExportApplication>('applications', {
		where: { ids: request.applicationIds },
		include: 'event,responder,response.question'
	});
	const byId = new Map(records.map((record) => [record.id, record]));
	const applications = request.applicationIds.flatMap((id) => byId.get(id) ?? []);
	if (applications.length !== request.applicationIds.length) {
		throw new ExportRequestError('One or more selected applications could not be found', 404);
	}

	if (applications.some((application) => application.event !== request.eventId)) {
		throw new ExportRequestError('All selected applications must belong to the same event');
	}

	return normalizeApplicationExport(
		request,
		event,
		questions,
		applications,
		(recordId, fileId, applicationId) => {
			const entry = findFile(recordId, fileId);
			if (entry?.group.application !== applicationId || !entry.file.shareToken) return;
			return { name: entry.file.name, url: downloadBase + entry.file.shareToken };
		}
	);
}
