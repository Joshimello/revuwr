<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Input } from '$lib/components/ui/input';
	import * as Table from '$lib/components/ui/table';
	import * as m from '$lib/paraglide/messages.js';
	import { pb } from '$lib/pocketbase/client';
	import {
		createActivityPreset,
		getActivityFieldLabel,
		getActivityRowNumberLabel,
		isActivityOptionsV2,
		type ActivityFieldDefinition,
		type ActivityFieldType,
		type ActivityPreset,
		type ActivityQuestionOptionsV2
	} from '@repo/form-schema';
	import { ArrowDown, ArrowUp, CirclePlus, Trash } from 'lucide-svelte';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';

	type LegacyOptions = {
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

	onMount(async () => {
		if (!questionId) return;
		try {
			const result = await pb.collection('answers').getList(1, 1, {
				filter: pb.filter('question = {:questionId}', { questionId })
			});
			hasAnswers = result.totalItems > 0;
		} catch {
			// The save path repeats this check. Failure here must not bypass enforcement.
		}
	});

	function changePreset(preset: ActivityPreset) {
		if (hasAnswers || v2?.preset === preset) return;
		options = createActivityPreset(preset);
	}

	function upgradeLegacy() {
		if (hasAnswers) {
			toast.error('This legacy field already has applications and cannot be upgraded.');
			return;
		}
		const upgraded = createActivityPreset('scheduled-session');
		upgraded.isControlCount = Boolean(options.isControlCount);
		upgraded.minCount = Number(options.minCount) || 0;
		upgraded.maxCount = Number(options.maxCount) || 0;
		options = upgraded;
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
				label: 'Custom field',
				required: false,
				enabled: true,
				builtIn: false,
				...(newFieldType === 'select'
					? { choices: [{ id: `choice-${crypto.randomUUID()}`, label: 'Option 1' }] }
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
				label: `Option ${(fields[fieldIndex].choices?.length ?? 0) + 1}`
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
</script>

{#if v2}
	<div class="space-y-5">
		{#if isEditing}
			{#if hasAnswers}
				<div class="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
					This activity schema is locked because an application already uses it. Display labels can
					still be changed.
				</div>
			{/if}

			<div class="space-y-2">
				<div class="text-sm font-medium">Activity layout</div>
				<div class="flex flex-wrap gap-2">
					<Button
						variant={v2.preset === 'scheduled-session' ? 'default' : 'outline'}
						disabled={hasAnswers}
						on:click={() => changePreset('scheduled-session')}>Scheduled session</Button
					>
					<Button
						variant={v2.preset === 'staff-plan' ? 'default' : 'outline'}
						disabled={hasAnswers}
						on:click={() => changePreset('staff-plan')}>Staff activity plan</Button
					>
				</div>
			</div>

			<div class="space-y-2">
				<div class="text-sm font-medium">Columns</div>
				{#each v2.fields as field, fieldIndex (field.id)}
					<div class="rounded-md border p-3">
						<div class="flex flex-wrap items-center gap-2">
							<div class="min-w-48 flex-1">
								<Input bind:value={field.label} placeholder={getActivityFieldLabel(field)} />
							</div>
							<span class="w-20 text-xs text-muted-foreground">{field.type}</span>
							<div class="flex items-center gap-1 text-xs">
								<Checkbox bind:checked={field.enabled} disabled={hasAnswers} /> Visible
							</div>
							<div class="flex items-center gap-1 text-xs">
								<Checkbox bind:checked={field.required} disabled={hasAnswers || !field.enabled} />
								Required
							</div>
							<Button
								variant="ghost"
								size="icon"
								disabled={hasAnswers || fieldIndex === 0}
								on:click={() => moveField(fieldIndex, -1)}><ArrowUp size="14" /></Button
							>
							<Button
								variant="ghost"
								size="icon"
								disabled={hasAnswers || fieldIndex === v2.fields.length - 1}
								on:click={() => moveField(fieldIndex, 1)}><ArrowDown size="14" /></Button
							>
							{#if !field.builtIn}
								<Button
									variant="ghost"
									size="icon"
									disabled={hasAnswers}
									on:click={() => removeField(fieldIndex)}><Trash size="14" /></Button
								>
							{/if}
						</div>

						{#if field.type === 'select'}
							<div class="mt-2 space-y-1 pl-2">
								{#each field.choices ?? [] as choice, choiceIndex (choice.id)}
									<div class="flex items-center gap-2">
										<Input
											bind:value={choice.label}
											placeholder={choice.id === 'physical'
												? 'Physical'
												: choice.id === 'online'
													? 'Online'
													: 'Choice label'}
										/>
										<Button
											variant="ghost"
											size="icon"
											disabled={hasAnswers || (field.choices?.length ?? 0) <= 1}
											on:click={() => removeChoice(fieldIndex, choiceIndex)}
											><Trash size="13" /></Button
										>
									</div>
								{/each}
								<Button
									variant="outline"
									size="sm"
									disabled={hasAnswers}
									on:click={() => addChoice(fieldIndex)}>Add choice</Button
								>
							</div>
						{/if}
					</div>
				{/each}

				<div class="flex flex-wrap items-center gap-2">
					<select
						bind:value={newFieldType}
						disabled={hasAnswers}
						class="h-9 rounded-md border bg-background px-3 text-sm"
					>
						<option value="text">Short text</option>
						<option value="longText">Multiline text</option>
						<option value="date">Date</option>
						<option value="time">Time</option>
						<option value="select">Dropdown</option>
						<option value="boolean">Yes / No</option>
					</select>
					<Button variant="outline" disabled={hasAnswers} on:click={addCustomField}>
						<CirclePlus size="16" /> Add custom column
					</Button>
				</div>
			</div>

			<div class="space-y-2 rounded-md border p-3">
				<div class="flex items-center gap-2">
					<Checkbox bind:checked={v2.showRowNumber} disabled={hasAnswers} />
					<span class="text-sm">Show automatic session number</span>
				</div>
				{#if v2.showRowNumber}
					<Input bind:value={v2.rowNumberLabel} placeholder={getActivityRowNumberLabel(v2)} />
				{/if}
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<Checkbox bind:checked={v2.isControlCount} disabled={hasAnswers} />
				<span>{m.control_activity_count()}</span>
				{#if v2.isControlCount}
					<Input type="number" bind:value={v2.minCount} class="h-8 w-20" min="0" disabled={hasAnswers} />
					<span>to</span>
					<Input type="number" bind:value={v2.maxCount} class="h-8 w-20" min="0" disabled={hasAnswers} />
				{/if}
			</div>
		{/if}

		<div class="overflow-x-auto rounded-md border">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						{#if v2.showRowNumber}
							<Table.Head class="whitespace-nowrap">{getActivityRowNumberLabel(v2)}</Table.Head>
						{/if}
						{#each enabledFields as field}
							<Table.Head class="whitespace-nowrap">{getActivityFieldLabel(field)}</Table.Head>
						{/each}
					</Table.Row>
				</Table.Header>
			</Table.Root>
		</div>

		{#if !isEditing}
			<span class="text-xs text-muted-foreground">
				{v2.preset === 'staff-plan' ? 'Staff activity plan' : 'Scheduled sessions'} ·
				{required ? m.required() : m.optional()}
				{#if v2.isControlCount} · {v2.minCount}–{v2.maxCount}{/if}
			</span>
		{/if}
	</div>
{:else}
	<div class="space-y-4">
		<div class="rounded-md border p-3 text-sm">
			<div class="font-medium">Legacy activity field</div>
			<div class="text-muted-foreground">
				Existing activity columns and saved responses will continue to use the original format.
			</div>
			{#if isEditing}
				<Button class="mt-3" variant="outline" disabled={hasAnswers} on:click={upgradeLegacy}>
					Upgrade to flexible scheduled sessions
				</Button>
			{/if}
		</div>
		{#if isEditing}
			<div class="flex flex-wrap items-center gap-2">
				<Checkbox bind:checked={options.isControlCount} disabled={hasAnswers} />
				<span>{m.control_activity_count()}</span>
				{#if options.isControlCount}
					<Input type="number" bind:value={options.minCount} class="h-8 w-20" min="0" disabled={hasAnswers} />
					<span>to</span>
					<Input type="number" bind:value={options.maxCount} class="h-8 w-20" min="0" disabled={hasAnswers} />
				{/if}
			</div>
		{/if}
	</div>
{/if}
