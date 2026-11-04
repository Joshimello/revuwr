import type { AnswersResponse, ApplicationsResponse, EventsResponse } from '@repo/db/types';

type ApplicationWithAnswers = ApplicationsResponse<{
	response: AnswersResponse[];
	event: EventsResponse;
}>;

export function applicationSummary(application: ApplicationWithAnswers) {
	const { id, status, serial, created, updated, submissionTime } = application;
	const { event, response } = application.expand;
	const representative = response.find((answer) => answer.question === event.reprQuestion);
	return {
		id,
		status,
		serial,
		created,
		updated,
		submissionTime,
		reprAnswer: typeof representative?.response === 'string' ? representative.response : '',
		completedCount: response.filter((answer) => answer.valid).length,
		totalCount: application.response.length,
		event: {
			id: event.id,
			status: event.status,
			name: event.name,
			canWithdraw: event.canWithdraw,
			responsePrefix: event.responsePrefix
		}
	};
}
