<script lang="ts">
	import * as Table from '$lib/components/ui/table';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import type { QuestionsResponse } from '@repo/db/types';
	import {
		getActivityDisplayValue,
		getActivityFieldLabel,
		getActivityRowNumberLabel,
		isActivityOptionsV2
	} from '@repo/form-schema';

	export let value: Record<string, unknown>[] = [];
	export let question: QuestionsResponse | undefined = undefined;

	$: options = isActivityOptionsV2(question?.options) ? question.options : null;
	$: fields = options?.fields.filter((field) => field.enabled) ?? [];
	let locale: 'en' | 'zh-tw';
	$: locale = getLocale() === 'zh' ? 'zh-tw' : 'en';

	function formatDate(value: unknown): string {
		if (typeof value !== 'string' || !value) return '';
		const date = new Date(`${value}T00:00:00Z`);
		if (Number.isNaN(date.getTime())) return value;
		return new Intl.DateTimeFormat(locale === 'zh-tw' ? 'zh-TW' : 'en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		}).format(date);
	}
</script>

<div class="overflow-x-auto">
	<Table.Root class="border">
		{#if options}
			<Table.Header>
				<Table.Row>
					{#if options.showRowNumber}
						<Table.Head class="whitespace-nowrap">{getActivityRowNumberLabel(options, locale)}</Table.Head>
					{/if}
					{#each fields as field (field.id)}
						<Table.Head class="whitespace-nowrap">{getActivityFieldLabel(field, locale)}</Table.Head>
					{/each}
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each value || [] as activity, index}
					<Table.Row>
						{#if options.showRowNumber}
							<Table.Cell class="text-center font-medium">{index + 1}</Table.Cell>
						{/if}
						{#each fields as field (field.id)}
							<Table.Cell class="whitespace-pre-wrap align-top">
								{field.type === 'date'
									? formatDate(activity[field.id])
									: getActivityDisplayValue(field, activity[field.id], locale)}
							</Table.Cell>
						{/each}
					</Table.Row>
				{/each}
			</Table.Body>
		{:else}
			<Table.Header>
				<Table.Row>
					<Table.Head>{m.activity_field_when()}</Table.Head>
					<Table.Head>{m.activity_field_topic()}</Table.Head>
					<Table.Head>{m.activity_field_venue()}</Table.Head>
					<Table.Head>{m.activity_field_note()}</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each value || [] as session}
					<Table.Row>
						<Table.Cell>
							<div class="font-medium">{formatDate(session.date)}</div>
							<div class="hidden text-sm text-muted-foreground md:inline">
								{String(session.startTime ?? '')} - {String(session.endTime ?? '')}
							</div>
						</Table.Cell>
						<Table.Cell><div class="font-medium">{String(session.topic ?? '')}</div></Table.Cell>
						<Table.Cell>
							<div class="font-medium">{session.form === 'physical'
									? m.activity_physical_session()
									: session.form === 'online'
										? m.activity_online_session()
										: String(session.form ?? '')}</div>
							<div class="hidden text-sm text-muted-foreground md:inline">
								{String(session.location ?? '')}
							</div>
						</Table.Cell>
						<Table.Cell>{String(session.note ?? '')}</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		{/if}
	</Table.Root>
</div>
