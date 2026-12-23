<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import * as Table from '$lib/components/ui/table';
	import { Textarea } from '$lib/components/ui/textarea';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import type { QuestionsResponse } from '@repo/db/types';
	import {
		getActivityDateLimits,
		getActivityDisplayValue,
		getActivityFieldLabel,
		getActivityRowNumberLabel,
		validateActivityAnswer,
		type ActivityAnswerRowV2,
		type ActivityQuestionOptionsV2
	} from '@repo/form-schema';
	import { ArrowDown, ArrowUp, CirclePlus, Edit, Trash } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import ActivityTimeSelect from './activity-time-select.svelte';
	import { formatActivityTime } from './activity-time';

	export let question: QuestionsResponse;
	export let options: ActivityQuestionOptionsV2;
	export let disabled = false;
	export let value: ActivityAnswerRowV2[];

	$: fields = options.fields.filter((field) => field.enabled);
	$: dateLimits = getActivityDateLimits(options);
	let locale: 'en' | 'zh-tw';
	$: locale = getLocale() === 'zh' ? 'zh-tw' : 'en';

	export const checkValid = (): [boolean, string] => {
		if (disabled) return [false, ''];
		const result = validateActivityAnswer(options, value, question.required);
		return result.valid ? [true, ''] : [false, result.error?.message ?? 'Invalid activity'];
	};

	onMount(() => {
		if (!value) value = [];
	});

	let open = false;
	let editIndex = -1;
	let newActivity: ActivityAnswerRowV2 = {};

	function startAdding() {
		editIndex = -1;
		newActivity = {};
	}

	function handleEdit(index: number) {
		editIndex = index;
		newActivity = { ...value[index] };
		open = true;
	}

	function setField(fieldId: string, fieldValue: string | boolean) {
		newActivity = { ...newActivity, [fieldId]: fieldValue };
	}

	function rowValidation(activity: ActivityAnswerRowV2) {
		return validateActivityAnswer(
			{ ...options, isControlCount: false, minCount: 0, maxCount: 0 },
			[activity],
			true,
			locale
		);
	}

	function handleSave() {
		if (!rowValidation(newActivity).valid) return;
		if (editIndex >= 0) {
			value[editIndex] = { ...newActivity };
			value = [...value];
		} else {
			value = [...value, { ...newActivity }];
		}
		open = false;
		editIndex = -1;
		newActivity = {};
	}

	function moveRow(index: number, direction: -1 | 1) {
		const target = index + direction;
		if (target < 0 || target >= value.length) return;
		const rows = [...value];
		[rows[index], rows[target]] = [rows[target], rows[index]];
		value = rows;
	}

	function displayValue(fieldId: string, fieldType: string, rawValue: unknown): string {
		const field = fields.find((item) => item.id === fieldId);
		if (!field) return '';
		if (fieldType === 'date' && typeof rawValue === 'string' && rawValue) {
			const date = new Date(`${rawValue}T00:00:00Z`);
			if (!Number.isNaN(date.getTime())) {
				return new Intl.DateTimeFormat(locale === 'zh-tw' ? 'zh-TW' : 'en-US', {
					year: 'numeric',
					month: 'short',
					day: 'numeric',
					timeZone: 'UTC'
				}).format(date);
			}
		}
		if (fieldType === 'time' && typeof rawValue === 'string') return formatActivityTime(rawValue, locale);
		return getActivityDisplayValue(field, rawValue, locale);
	}
</script>

{#if value}
	<div class="rounded-md border">
		<div class="overflow-x-auto">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						{#if options.showRowNumber}
							<Table.Head class="whitespace-nowrap">{getActivityRowNumberLabel(options, locale)}</Table.Head>
						{/if}
						{#each fields as field (field.id)}
							<Table.Head class="whitespace-nowrap">{getActivityFieldLabel(field, locale)}</Table.Head>
						{/each}
						<Table.Head></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each value as activity, index}
						<Table.Row>
							{#if options.showRowNumber}
								<Table.Cell class="text-center font-medium">{index + 1}</Table.Cell>
							{/if}
							{#each fields as field (field.id)}
								<Table.Cell class="min-w-32 whitespace-pre-wrap align-top">
									{displayValue(field.id, field.type, activity[field.id])}
								</Table.Cell>
							{/each}
							<Table.Cell class="text-end">
								<div class="flex items-center justify-end gap-1">
									<Button
										size="icon"
										variant="ghost"
										disabled={disabled || index === 0}
										on:click={() => moveRow(index, -1)}><ArrowUp size={16} /></Button
									>
									<Button
										size="icon"
										variant="ghost"
										disabled={disabled || index === value.length - 1}
										on:click={() => moveRow(index, 1)}><ArrowDown size={16} /></Button
									>
									<Button {disabled} size="icon" variant="ghost" on:click={() => handleEdit(index)}>
										<Edit size={16} />
									</Button>
									<Button
										{disabled}
										size="icon"
										variant="ghost"
										on:click={() => (value = value.filter((_, rowIndex) => rowIndex !== index))}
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
					<Button
						{disabled}
						variant="ghost"
						class="w-full"
						{...props}
						on:click={startAdding}
					>
						<CirclePlus size={16} />
						{m.activity_add_session()}
					</Button>
					{/snippet}
				</Dialog.Trigger>
				<Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
					<Dialog.Header>
						<Dialog.Title>
							{editIndex >= 0 ? m.activity_editing_session() : m.activity_adding_session()}
						</Dialog.Title>
					</Dialog.Header>
					<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
						{#each fields as field (field.id)}
							<div class:md:col-span-2={field.type === 'longText'}>
								<Label for={`activity-${field.id}`}>
									{getActivityFieldLabel(field, locale)}{field.required ? ' *' : ''}
								</Label>
								{#if field.type === 'longText'}
									<Textarea
										id={`activity-${field.id}`}
										value={String(newActivity[field.id] ?? '')}
										on:input={(event) => setField(field.id, event.currentTarget.value)}
									/>
								{:else if field.type === 'time'}
									<ActivityTimeSelect
										value={String(newActivity[field.id] ?? '')}
										label={getActivityFieldLabel(field, locale)}
										on:valueChange={(event) => setField(field.id, event.detail)}
									/>
								{:else if field.type === 'select'}
									<select
										id={`activity-${field.id}`}
										class="h-10 w-full rounded-md border bg-background px-3 text-sm"
										value={String(newActivity[field.id] ?? '')}
										on:change={(event) => setField(field.id, event.currentTarget.value)}
									>
										<option value="">{m.select_placeholder()}</option>
										{#each field.choices ?? [] as choice (choice.id)}
											<option value={choice.id}>{getActivityDisplayValue(field, choice.id, locale)}</option>
										{/each}
									</select>
								{:else if field.type === 'boolean'}
									<select
										id={`activity-${field.id}`}
										class="h-10 w-full rounded-md border bg-background px-3 text-sm"
										value={newActivity[field.id] === true
											? 'true'
											: newActivity[field.id] === false
												? 'false'
												: ''}
										on:change={(event) =>
											setField(
												field.id,
												event.currentTarget.value === ''
													? ''
													: event.currentTarget.value === 'true'
											)}
									>
										<option value="">{m.select_placeholder()}</option>
										<option value="true">{m.option_yes()}</option>
										<option value="false">{m.option_no()}</option>
									</select>
								{:else}
									<Input
										id={`activity-${field.id}`}
										type={field.type === 'date' ? 'date' : 'text'}
										min={field.type === 'date' ? dateLimits.minDate : undefined}
										max={field.type === 'date' ? dateLimits.maxDate : undefined}
										value={String(newActivity[field.id] ?? '')}
										on:input={(event) => setField(field.id, event.currentTarget.value)}
									/>
								{/if}
							</div>
						{/each}
						{#if !rowValidation(newActivity).valid && Object.keys(newActivity).length > 0}
							<div class="text-sm text-destructive md:col-span-2">
								{rowValidation(newActivity).error?.message}
							</div>
						{/if}
						<Button
							class="md:col-span-2"
							on:click={handleSave}
							disabled={!rowValidation(newActivity).valid}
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
