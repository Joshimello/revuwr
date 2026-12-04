<script lang="ts">
	import { goto } from '$app/navigation';
	import { PUBLIC_BASE_PATH } from '$app/env/public';
	import { setBreadcrumbs } from '$lib/breadcrumbs.js';
	import DateRangePicker from '$lib/components/date-range-picker.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as m from '$lib/paraglide/messages.js';
	import { api } from '$lib/data/client';
	import type { EventsResponse } from '@repo/db/types';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';

	// Set breadcrumbs for new event page
	setBreadcrumbs([
		{
			text: m.events(),
			href: `${PUBLIC_BASE_PATH}/events`
		},
		{
			text: m.new_event(),
			href: `${PUBLIC_BASE_PATH}/events/new`
		}
	]);

	let settings = {
		status: 'active',
		name: '',
		description: '',
		startDate: new Date(),
		endDate: new Date(),
		beforeStartDate: 'disallow',
		afterStartDate: 'disallow',
		responseLimit: 1,
		responsePrefix: ''
	};

	let sourceEvents: EventsResponse[] = [];
	let sourceId = '';
	let isCopying = false;

	onMount(async () => {
		try {
			sourceEvents = await api.list<EventsResponse>('events', { sort: '-created' });
		} catch (err) {
			toast.error(err instanceof Error ? err.message : m.error_occurred());
		}
	});

	async function handleCopyEvent() {
		const source = sourceEvents.find((event) => event.id === sourceId);
		if (!source || isCopying) return;

		isCopying = true;
		try {
			const copy = await api.command<EventsResponse>('copy-event', {
				id: source.id,
				name: m.copied_event_name({ name: source.name ?? '' })
			});
			await goto(`${PUBLIC_BASE_PATH}/events/${copy.id}/settings`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : m.error_occurred());
		} finally {
			isCopying = false;
		}
	}

	const handleNumberInput = (event: InputEvent) => {
		const target = event.target as HTMLInputElement;
		const value = Number(target.value);
		settings.responseLimit = value;
	};

	const handleCreateEvent = async () => {
		try {
			const response = await api.create('events', settings);
			toast.success('Event created');
			goto(`${PUBLIC_BASE_PATH}/events/${response.id}`);
		} catch (err) {
			if (err instanceof Error) {
				toast.error(err.message);
			} else {
				toast.error('An error occurred');
				console.error(err);
			}
		}
	};
</script>

<div class="flex items-center">
	<h1 class="text-lg font-semibold md:text-2xl">
		{m.create_a_new_event()}
	</h1>
</div>

{#if sourceEvents.length}
	<Card.Root class="max-w-3xl">
		<Card.Header>
			<Card.Title>{m.copy_existing_form()}</Card.Title>
			<Card.Description>{m.copy_existing_form_desc()}</Card.Description>
		</Card.Header>
		<Card.Content class="flex flex-wrap items-end gap-3">
			<div class="grid min-w-0 flex-1 gap-3">
				<Label for="source-event">{m.source_event()}</Label>
				<select
					id="source-event"
					class="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
					bind:value={sourceId}
				>
					<option value="" disabled>{m.select_source_event()}</option>
					{#each sourceEvents as source (source.id)}
						<option value={source.id}>{source.name}</option>
					{/each}
				</select>
			</div>
			<Button disabled={!sourceId || isCopying} on:click={handleCopyEvent}>{m.copy_form()}</Button>
		</Card.Content>
	</Card.Root>
{/if}

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>
			{m.event_details()}
		</Card.Title>
		<Card.Description>
			{m.event_details_desc()}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="grid gap-3">
				<Label for="name">
					{m.name()}
				</Label>
				<Input id="name" type="text" class="w-full" bind:value={settings.name} />
			</div>
			<div class="grid gap-3">
				<Label for="description">
					{m.description()}
				</Label>
				<Textarea id="description" class="h-64 min-h-16" bind:value={settings.description} />
			</div>
		</div>
	</Card.Content>
</Card.Root>

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>
			{m.event_visibility()}
		</Card.Title>
		<Card.Description>
			{m.event_visibility_desc()}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="grid gap-3">
				<Label for="name">
					{m.start_and_end_date()}
				</Label>
				<DateRangePicker bind:sValue={settings.startDate} bind:eValue={settings.endDate} />
			</div>
		</div>
	</Card.Content>
</Card.Root>

<span>
	{m.new_event_footnote()}
</span>

<Button class="max-w-3xl py-8" on:click={handleCreateEvent}>
	{m.create_event()}
</Button>
