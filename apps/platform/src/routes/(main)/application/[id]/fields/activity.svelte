<script lang="ts">
	import DatePicker from '$lib/components/date-picker.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import * as RadioGroup from '$lib/components/ui/radio-group';
	import * as Table from '$lib/components/ui/table';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import type { QuestionsResponse } from '@repo/db/types';
	import { parseDate } from '@internationalized/date';
	import { CirclePlus, Edit, Trash } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { getActivityDateLimits, isActivityOptionsV2, validateActivityDate } from '@repo/form-schema';
	import ActivityV2 from './activity-v2.svelte';
	import ActivityTimeSelect from './activity-time-select.svelte';
	import { formatActivityTime } from './activity-time';

	export let question: QuestionsResponse;
	const legacyOptions = question.options as {
		isControlCount: boolean;
		minCount: number;
		maxCount: number;
	};
	$: v2Options = isActivityOptionsV2(question.options) ? question.options : null;
	$: dateLimits = getActivityDateLimits(question.options);
	let v2Component: { checkValid: () => [boolean, string] } | undefined;

	export let disabled = false;
	// Legacy and schema-driven activity rows intentionally have different shapes.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	export let value: any[];

	export const checkValid = () => {
		if (v2Options) return v2Component?.checkValid() ?? [false, ''];
		if (value == null || disabled) {
			return [false, ''];
		}
		if (
			legacyOptions.isControlCount &&
			(value.length < legacyOptions.minCount || value.length > legacyOptions.maxCount)
		) {
			return [
				false,
				m.activity_sessions_required({
					min: legacyOptions.minCount,
					max: legacyOptions.maxCount
				})
			];
		}
		if (question.required && value.length == 0) {
			return [false, m.activity_please_fill_field()];
		}
		return [true, ''];
	};

	onMount(() => {
		if (!value) {
			value = [];
		}
	});

	let newActivity = {
		date: '',
		startTime: '',
		endTime: '',
		topic: '',
		form: '',
		location: '',
		note: ''
	};

	let open = false;
	let editIndex = -1;
	$: dateError = newActivity.date && (dateLimits.minDate || dateLimits.maxDate)
		? validateActivityDate(newActivity.date, dateLimits, getLocale()).error?.message
		: undefined;

	// Time validation
	$: isTimeValid = () => {
		if (!newActivity.startTime || !newActivity.endTime) return true;
		const start = new Date(`2000-01-01T${newActivity.startTime}`);
		const end = new Date(`2000-01-01T${newActivity.endTime}`);
		return start < end;
	};

	const handleAdd = () => {
		if (dateError) return;
		open = false;
		if (editIndex >= 0) {
			// Editing existing activity
			value[editIndex] = { ...newActivity };
			value = [...value]; // Trigger reactivity
			editIndex = -1;
		} else {
			// Adding new activity
			value = [...value, newActivity];
		}
		newActivity = {
			date: '',
			startTime: '',
			endTime: '',
			topic: '',
			form: '',
			location: '',
			note: ''
		};
	};

	const handleEdit = (index: number) => {
		editIndex = index;
		newActivity = { ...value[index] };
		open = true;
	};
</script>

{#if dateLimits.minDate && dateLimits.maxDate}
	<p class="mb-2 text-sm text-muted-foreground">
		{m.activity_date_between({ first: dateLimits.minDate, last: dateLimits.maxDate })}
	</p>
{:else if dateLimits.minDate}
	<p class="mb-2 text-sm text-muted-foreground">
		{m.activity_date_from({ date: dateLimits.minDate })}
	</p>
{:else if dateLimits.maxDate}
	<p class="mb-2 text-sm text-muted-foreground">
		{m.activity_date_through({ date: dateLimits.maxDate })}
	</p>
{/if}

{#if v2Options}
	<ActivityV2
		bind:this={v2Component}
		{question}
		options={v2Options}
		{disabled}
		bind:value
	/>
{:else if value}
	<div class="rounded-md border">
		<div class="overflow-x-auto">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head class="whitespace-nowrap">{m.activity_field_when()}</Table.Head>
						<Table.Head class="whitespace-nowrap">{m.activity_field_topic()}</Table.Head>
						<Table.Head class="whitespace-nowrap">{m.activity_field_venue()}</Table.Head>
						<Table.Head class="whitespace-nowrap">{m.activity_field_note()}</Table.Head>
						<Table.Head></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each value as session, index}
						<Table.Row>
							<Table.Cell class="whitespace-nowrap">
								<div class="font-medium">
									{new Date(session.date).toLocaleDateString(getLocale() === 'zh' ? 'zh-TW' : 'en-US', {
										year: 'numeric',
										month: 'short',
										day: 'numeric'
									})}
								</div>
								<div class="hidden text-sm text-muted-foreground md:inline">
									{formatActivityTime(session.startTime, getLocale())} – {formatActivityTime(session.endTime, getLocale())}
								</div>
							</Table.Cell>
							<Table.Cell class="whitespace-nowrap">
								<div class="font-medium">
									{session.topic}
								</div>
							</Table.Cell>
							<Table.Cell class="whitespace-nowrap">
								<div class="font-medium">
									{session.form === 'physical'
										? m.activity_physical_session()
										: session.form === 'online'
											? m.activity_online_session()
											: session.form}
								</div>
								<div class="hidden text-sm text-muted-foreground md:inline">
									{session.location}
								</div>
							</Table.Cell>
							<Table.Cell class="whitespace-nowrap">
								{session.note}
							</Table.Cell>
							<Table.Cell class="text-end">
								<div class="flex items-center gap-1">
									<Button {disabled} size="icon" variant="ghost" on:click={() => handleEdit(index)}>
										<Edit size={16} />
									</Button>
									<Button
										{disabled}
										size="icon"
										variant="ghost"
										on:click={() => {
											value = value.filter((_, i) => i !== index);
										}}
									>
										<Trash size={16} />
									</Button>
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<div class="flex justify-center border-t p-1">
			<Dialog.Root bind:open>
				<Dialog.Trigger>
					{#snippet child({ props })}
					<Button {disabled} variant="ghost" class="w-full" {...props}>
						<CirclePlus size={16} />
						{m.activity_add_session()}
					</Button>
					{/snippet}
				</Dialog.Trigger>
				<Dialog.Content>
					<Dialog.Header>
						<Dialog.Title>
							{editIndex >= 0 ? m.activity_editing_session() : m.activity_adding_session()}
						</Dialog.Title>
						<Dialog.Description></Dialog.Description>
					</Dialog.Header>
					<div class="grid grid-cols-1 gap-2 md:grid-cols-2">
						<div class="">
							<Label for="topic">{m.activity_learning_topic()}</Label>
							<Input bind:value={newActivity.topic} id="topic" />
						</div>
						<div class="">
							<Label for="date">{m.activity_date()}</Label>
							<DatePicker
								minValue={dateLimits.minDate ? parseDate(dateLimits.minDate) : undefined}
								maxValue={dateLimits.maxDate ? parseDate(dateLimits.maxDate) : undefined}
								onValueChange={(v) => {
									newActivity.date = v?.toString() ?? '';
								}}
							/>
							{#if dateError}
								<p class="text-sm text-destructive">{dateError}</p>
							{/if}
						</div>
						<div class="">
							<Label>
								{m.activity_starting_time()}
								{#if newActivity.startTime && newActivity.endTime && !isTimeValid()}
									<span class="text-destructive">{m.activity_time_validation_error()}</span>
								{/if}
							</Label>
							<ActivityTimeSelect
								bind:value={newActivity.startTime}
								label={m.activity_starting_time()}
							/>
						</div>
						<div class="">
							<Label>{m.activity_ending_time()}</Label>
							<ActivityTimeSelect
								bind:value={newActivity.endTime}
								label={m.activity_ending_time()}
							/>
						</div>
						<div class="mt-2.5">
							<RadioGroup.Root bind:value={newActivity.form}>
								<div class="flex items-center space-x-2">
									<RadioGroup.Item value="physical" />
									<Label>{m.activity_physical_session()}</Label>
								</div>
								<div class="flex items-center space-x-2">
									<RadioGroup.Item value="online" />
									<Label>{m.activity_online_session()}</Label>
								</div>
							</RadioGroup.Root>
						</div>
						<div class="">
							<Label for="location">{m.activity_location()}</Label>
							<Input bind:value={newActivity.location} id="location" />
						</div>
						<div class="md:col-span-2">
							<Label for="note">{m.activity_extra_info()}</Label>
							<Input bind:value={newActivity.note} id="note" />
						</div>
						<Button
							class="mt-6 md:col-span-2"
							on:click={handleAdd}
							disabled={[
								newActivity.date,
								newActivity.startTime,
								newActivity.endTime,
								newActivity.topic,
								newActivity.form,
								newActivity.location
							].some((i) => i === '') || !isTimeValid() || Boolean(dateError)}
						>
							{editIndex >= 0
								? m.activity_update_session_button()
								: m.activity_add_session_button()}
						</Button>
					</div>
				</Dialog.Content>
			</Dialog.Root>
		</div>
	</div>
{/if}
