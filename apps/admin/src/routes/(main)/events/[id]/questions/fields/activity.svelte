<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import * as Table from '$lib/components/ui/table';
	import * as m from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import { api } from '$lib/data/client';
	import {
		createActivityPreset,
		getActivityFieldLabel,
		getActivityRowNumberLabel,
		isActivityOptionsV2,
		type ActivityFieldDefinition,
		type ActivityDateLimits,
		type ActivityFieldType,
		type ActivityPreset,
		type ActivityQuestionOptionsV2
	} from '@repo/form-schema';
	import { ArrowDown, ArrowUp, ChevronDown, CirclePlus, Trash } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';

	type LegacyOptions = ActivityDateLimits & {
		isControlCount?: boolean;
		minCount?: number;
		maxCount?: number;
	};

	export let options: LegacyOptions | ActivityQuestionOptionsV2;
	export let isEditing: boolean;
	export let required: boolean;
	export let questionId = '';

	let hasAnswers = false;
	let newFieldType: ActivityFieldType = 'text';

	$: v2 = isActivityOptionsV2(options) ? options : null;
	$: enabledFields = v2?.fields.filter((field) => field.enabled) ?? [];
	let locale: 'zh-tw' | 'en';
	$: locale = getLocale() === 'zh-tw' ? 'zh-tw' : 'en';

	function fieldTypeLabel(type: ActivityFieldType): string {
		switch (type) {
			case 'longText':
				return m.multiline_text();
			case 'date':
				return m.date();
			case 'time':
				return m.time();
			case 'select':
				return m.dropdown();
			case 'boolean':
				return m.yes_no();
			default:
				return m.short_text();
		}
	}

	onMount(async () => {
		if (!questionId) return;
		try {
			const result = await api.page('answers', 1, 1, {
				where: { question: questionId }
			});
			hasAnswers = result.totalItems > 0;
		} catch {
			// The save path repeats this check. Failure here must not bypass enforcement.
		}
	});

	function changePreset(preset: ActivityPreset) {
		if (hasAnswers || v2?.preset === preset) return;
		options = {
			...createActivityPreset(preset),
			minDate: options?.minDate,
			maxDate: options?.maxDate
		};
	}

	function upgradeLegacy() {
		if (hasAnswers) {
			toast.error(m.legacy_upgrade_unavailable());
			return;
		}
		const upgraded = createActivityPreset('scheduled-session');
		upgraded.isControlCount = Boolean(options.isControlCount);
		upgraded.minCount = Number(options.minCount) || 0;
		upgraded.maxCount = Number(options.maxCount) || 0;
		options = { ...upgraded, minDate: options.minDate, maxDate: options.maxDate };
	}

	function updateDateLimit(key: 'minDate' | 'maxDate', value: string) {
		options = { ...options, [key]: value || undefined };
	}

	function updateFields(fields: ActivityFieldDefinition[]) {
		if (!v2) return;
		options = { ...v2, fields };
	}

	function addCustomField() {
		if (!v2 || hasAnswers) return;
		const id = `custom-${crypto.randomUUID()}`;
		updateFields([
			...v2.fields,
			{
				id,
				type: newFieldType,
				label: m.custom_field(),
				required: false,
				enabled: true,
				builtIn: false,
				...(newFieldType === 'select'
					? { choices: [{ id: `choice-${crypto.randomUUID()}`, label: m.option_number({ number: 1 }) }] }
					: {})
			}
		]);
	}

	function moveField(index: number, direction: -1 | 1) {
		if (!v2 || hasAnswers) return;
		const target = index + direction;
		if (target < 0 || target >= v2.fields.length) return;
		const fields = [...v2.fields];
		[fields[index], fields[target]] = [fields[target], fields[index]];
		updateFields(fields);
	}

	function removeField(index: number) {
		if (!v2 || hasAnswers || v2.fields[index].builtIn) return;
		updateFields(v2.fields.filter((_, fieldIndex) => fieldIndex !== index));
	}

	function addChoice(fieldIndex: number) {
		if (!v2 || hasAnswers) return;
		const fields = structuredClone(v2.fields);
		fields[fieldIndex].choices = [
			...(fields[fieldIndex].choices ?? []),
			{
				id: `choice-${crypto.randomUUID()}`,
				label: m.option_number({ number: (fields[fieldIndex].choices?.length ?? 0) + 1 })
			}
		];
		updateFields(fields);
	}

	function removeChoice(fieldIndex: number, choiceIndex: number) {
		if (!v2 || hasAnswers) return;
		const fields = structuredClone(v2.fields);
		fields[fieldIndex].choices = fields[fieldIndex].choices?.filter(
			(_, index) => index !== choiceIndex
		);
		updateFields(fields);
	}

	function updateV2Count(key: 'minCount' | 'maxCount', event: Event) {
		if (!v2) return;
		const input = event.target as HTMLInputElement;
		if (input.value === '') return;
		options = { ...v2, [key]: input.valueAsNumber };
	}

	function finishV2Count(key: 'minCount' | 'maxCount', event: Event) {
		if (!v2) return;
		const input = event.target as HTMLInputElement;
		if (input.value === '') options = { ...v2, [key]: 0 };
	}
</script>

{#if isEditing}
	<fieldset class="mb-4 space-y-2">
		<legend class="text-sm font-medium">{m.activity_date_limits()}</legend>
		<div class="grid gap-3 sm:grid-cols-2">
			<div class="grid gap-2">
				<Label for="activity-min-date-{questionId}">{m.activity_min_date()}</Label>
				<Input
					id="activity-min-date-{questionId}"
					type="date"
					value={options?.minDate ?? ''}
					on:input={(event) => updateDateLimit('minDate', event.currentTarget.value)}
				/>
			</div>
			<div class="grid gap-2">
				<Label for="activity-max-date-{questionId}">{m.activity_max_date()}</Label>
				<Input
					id="activity-max-date-{questionId}"
					type="date"
					value={options?.maxDate ?? ''}
					on:input={(event) => updateDateLimit('maxDate', event.currentTarget.value)}
				/>
			</div>
		</div>
		<p class="text-xs text-muted-foreground">{m.activity_date_limits_desc()}</p>
	</fieldset>
{/if}

{#if v2}
	<div class="space-y-4">
		{#if isEditing}
			{#if hasAnswers}
				<div class="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
					{m.activity_schema_locked()}
				</div>
			{/if}

			<div class="flex flex-col gap-2 md:flex-row md:items-center">
				<div class="text-sm font-medium md:w-32 md:shrink-0">{m.activity_layout()}</div>
				<div class="flex flex-wrap gap-2">
					<Button
						size="sm"
						variant={v2.preset === 'scheduled-session' ? 'default' : 'outline'}
						disabled={hasAnswers}
						on:click={() => changePreset('scheduled-session')}>{m.scheduled_session()}</Button
					>
					<Button
						size="sm"
						variant={v2.preset === 'staff-plan' ? 'default' : 'outline'}
						disabled={hasAnswers}
						on:click={() => changePreset('staff-plan')}>{m.staff_activity_plan()}</Button
					>
				</div>
			</div>

			<div class="space-y-2">
				<div class="text-sm font-medium">{m.columns()}</div>
				{#each v2.fields as field, fieldIndex (field.id)}
					<div class="rounded-md border p-2">
						<div class="flex flex-wrap items-center gap-2">
							<div class="min-w-48 flex-1">
								<Input
									class="h-8"
									bind:value={field.label}
									placeholder={getActivityFieldLabel(field, locale)}
								/>
							</div>
							<span class="w-20 text-xs text-muted-foreground">{fieldTypeLabel(field.type)}</span>
							<div class="flex items-center gap-1 text-xs">
								<Checkbox bind:checked={field.enabled} disabled={hasAnswers} /> {m.visible()}
							</div>
							<div class="flex items-center gap-1 text-xs">
								<Checkbox bind:checked={field.required} disabled={hasAnswers || !field.enabled} />
								{m.required()}
							</div>
							<Button
								variant="ghost"
								size="icon"
								class="h-8 w-8 shrink-0"
								disabled={hasAnswers || fieldIndex === 0}
								on:click={() => moveField(fieldIndex, -1)}><ArrowUp size={14} /></Button
							>
							<Button
								variant="ghost"
								size="icon"
								class="h-8 w-8 shrink-0"
								disabled={hasAnswers || fieldIndex === v2.fields.length - 1}
								on:click={() => moveField(fieldIndex, 1)}><ArrowDown size={14} /></Button
							>
							{#if !field.builtIn}
								<Button
									variant="ghost"
									size="icon"
									class="h-8 w-8 shrink-0"
									disabled={hasAnswers}
									on:click={() => removeField(fieldIndex)}><Trash size={14} /></Button
								>
							{/if}
						</div>

						{#if field.type === 'select'}
							<details class="group mt-1.5 border-t pt-1.5">
								<summary
									class="flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-muted-foreground"
								>
									<ChevronDown class="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
									{m.options_count({ count: field.choices?.length ?? 0 })}
								</summary>
								<div class="grid gap-1 pt-1.5 md:grid-cols-2 xl:grid-cols-3">
									{#each field.choices ?? [] as choice, choiceIndex (choice.id)}
										<div class="flex items-center gap-1">
											<Input
												class="h-8"
												bind:value={choice.label}
												placeholder={choice.id === 'physical'
													? m.physical()
													: choice.id === 'online'
														? m.online()
														: m.choice_label()}
											/>
											<Button
												variant="ghost"
												size="icon"
												class="h-8 w-8 shrink-0"
												disabled={hasAnswers || (field.choices?.length ?? 0) <= 1}
												on:click={() => removeChoice(fieldIndex, choiceIndex)}
												><Trash size={13} /></Button
											>
										</div>
									{/each}
									<Button
										variant="outline"
										size="sm"
										class="h-8 justify-self-start"
										disabled={hasAnswers}
										on:click={() => addChoice(fieldIndex)}>{m.add_choice()}</Button
									>
								</div>
							</details>
						{/if}
					</div>
				{/each}

				<div class="flex flex-wrap items-center gap-2 pt-1">
					<select
						bind:value={newFieldType}
						disabled={hasAnswers}
						class="h-9 rounded-md border bg-background px-3 text-sm"
					>
						<option value="text">{m.short_text()}</option>
						<option value="longText">{m.multiline_text()}</option>
						<option value="date">{m.date()}</option>
						<option value="time">{m.time()}</option>
						<option value="select">{m.dropdown()}</option>
						<option value="boolean">{m.yes_no()}</option>
					</select>
					<Button size="sm" variant="outline" disabled={hasAnswers} on:click={addCustomField}>
						<CirclePlus size={16} /> {m.add_custom_column()}
					</Button>
				</div>
			</div>

			<div class="flex flex-col gap-2 rounded-md border p-2 md:flex-row md:items-center">
				<div class="flex items-center gap-2">
					<Checkbox bind:checked={v2.showRowNumber} disabled={hasAnswers} />
					<span class="text-sm">{m.show_automatic_session_number()}</span>
				</div>
				{#if v2.showRowNumber}
					<Input
						class="h-8 md:max-w-xs"
						bind:value={v2.rowNumberLabel}
						placeholder={getActivityRowNumberLabel(v2, locale)}
					/>
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<Checkbox bind:checked={v2.isControlCount} disabled={hasAnswers} />
				<span>{m.control_activity_count()}</span>
				{#if v2.isControlCount}
					<Input
						type="number"
						value={v2.minCount}
						class="h-8 w-20"
						min="0"
						disabled={hasAnswers}
						on:input={(event) => updateV2Count('minCount', event)}
						on:blur={(event) => finishV2Count('minCount', event)}
					/>
					<span>{m.range_to()}</span>
					<Input
						type="number"
						value={v2.maxCount}
						class="h-8 w-20"
						min="0"
						disabled={hasAnswers}
						on:input={(event) => updateV2Count('maxCount', event)}
						on:blur={(event) => finishV2Count('maxCount', event)}
					/>
				{/if}
			</div>
		{/if}

		<div class="overflow-x-auto rounded-md border">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						{#if v2.showRowNumber}
							<Table.Head class="whitespace-nowrap">{getActivityRowNumberLabel(v2, locale)}</Table.Head>
						{/if}
						{#each enabledFields as field}
							<Table.Head class="whitespace-nowrap">{getActivityFieldLabel(field, locale)}</Table.Head>
						{/each}
					</Table.Row>
				</Table.Header>
			</Table.Root>
		</div>
	</div>
{:else}
	<div class="space-y-4">
		<div class="rounded-md border p-3 text-sm">
			<div class="font-medium">{m.legacy_activity_field()}</div>
			<div class="text-muted-foreground">
				{m.legacy_activity_field_desc()}
			</div>
			{#if isEditing}
				<Button class="mt-3" variant="outline" disabled={hasAnswers} on:click={upgradeLegacy}>
					{m.upgrade_flexible_sessions()}
				</Button>
			{/if}
		</div>
		{#if isEditing}
			<div class="flex flex-wrap items-center gap-2">
				<Checkbox bind:checked={options.isControlCount} disabled={hasAnswers} />
				<span>{m.control_activity_count()}</span>
				{#if options.isControlCount}
					<Input type="number" bind:value={options.minCount} class="h-8 w-20" min="0" disabled={hasAnswers} />
					<span>{m.range_to()}</span>
					<Input type="number" bind:value={options.maxCount} class="h-8 w-20" min="0" disabled={hasAnswers} />
				{/if}
			</div>
		{/if}
	</div>
{/if}

{#if !isEditing}
	<div class="mt-1 text-xs text-muted-foreground">
		{#if required}
			<span class="text-destructive">{m.required()}</span>
		{:else}
			<span>{m.optional()}</span>
		{/if}
		{#if v2}
			· {v2.preset === 'staff-plan' ? m.staff_activity_plan() : m.scheduled_sessions()}
			{#if v2.isControlCount} · {v2.minCount}–{v2.maxCount}{/if}
		{/if}
	</div>
{/if}
