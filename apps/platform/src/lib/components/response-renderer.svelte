<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { m } from '$lib/paraglide/messages.js';
	import { fileUrl } from '$lib/data/client';
	import type { AnswersResponse, QuestionsResponse } from '@repo/db/types';
	import BudgetRenderer from './budget-renderer.svelte';
	import ActivityTable from './activity-table.svelte';
	import MemberTable from './member-table.svelte';

	type ExpandedAnswer = AnswersResponse<
		any,
		{
			question: QuestionsResponse<any, any>;
		}
	>;

	export let data: ExpandedAnswer | null | undefined;
	const response = data?.response;
	const question = data?.expand?.question;
</script>

{#if question}
	{#if response == null}
		<span> - </span>
	{:else if ['shortText', 'longText', 'email', 'phone'].includes(question.type)}
		<span>{response}</span>
	{:else if question.type == 'radio'}
		{#if question.options?.choices && response.selected == question.options.choices.length}
			<span>{response.others}</span>
		{:else if question.options?.choices}
			<span>{question.options.choices[response.selected]}</span>
		{/if}
	{:else if question.type == 'checkbox'}
		{#if question.options?.choices}
			{#each [...response.selected] as selected, index}
				{[...question.options.choices, response.others][
					selected
				]}{#if index < response.selected.length - 1}<span>, </span>
				{/if}
			{/each}
			{#if response.selected.length == 0}
				<span>{m.response_no_selection()}</span>
			{/if}
		{/if}
	{:else if question.type == 'budget'}
		<Dialog.Root>
			<Dialog.Trigger>
				{#snippet child({ props })}
				<Button {...props} variant="outline">{m.response_open_table()}</Button>
				{/snippet}
			</Dialog.Trigger>
			<Dialog.Content class="max-w-screen">
				<BudgetRenderer data={response} />
			</Dialog.Content>
		</Dialog.Root>
	{:else if question.type === 'member'}
		<Dialog.Root>
			<Dialog.Trigger>
				{#snippet child({ props })}
				<Button {...props} variant="outline">{m.response_open_table()}</Button>
				{/snippet}
			</Dialog.Trigger>
			<Dialog.Content class="max-w-screen">
				<MemberTable value={response} {question} />
			</Dialog.Content>
		</Dialog.Root>
	{:else if question.type === 'activity'}
		<Dialog.Root>
			<Dialog.Trigger>
				{#snippet child({ props })}
				<Button {...props} variant="outline">{m.response_open_table()}</Button>
				{/snippet}
			</Dialog.Trigger>
			<Dialog.Content class="max-w-screen">
				<ActivityTable value={response} {question} />
			</Dialog.Content>
		</Dialog.Root>
	{:else if question.type == 'file'}
		{#if response}
			<div class="flex flex-col">
				{#each response as files}
					{#each files.files as file}
						<a
							class="text-blue-500 underline"
							href={fileUrl(files.collectionId, files.recordId, file)}
							target="_blank"
						>
							{file}
						</a>
					{/each}
				{/each}
			</div>
		{/if}
	{:else}
		<span>
			{JSON.stringify(response)}
		</span>
	{/if}
{/if}
