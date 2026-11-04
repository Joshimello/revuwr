import type {
	AnswersResponse,
	ApplicationsResponse,
	QuestionsResponse,
	UsersResponse
} from '@repo/db/types';
import { writable } from 'svelte/store';

type ExpandedApplication = ApplicationsResponse<{
	responder: UsersResponse;
	response: AnswersResponse<
		any,
		{
			question: QuestionsResponse;
		}
	>[];
}>;

export const applications = writable<ExpandedApplication[]>([]);
