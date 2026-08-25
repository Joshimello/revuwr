<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Input } from '$lib/components/ui/input';
	import * as Table from '$lib/components/ui/table';
	import * as m from '$lib/paraglide/messages.js';
	import { pb } from '$lib/pocketbase/client';
	import {
		createMemberPreset,
		getMemberFieldLabel,
		isMemberOptionsV2,
		type MemberFieldDefinition,
		type MemberFieldType,
		type MemberQuestionOptionsV2,
		type MemberType
	} from '@repo/form-schema';
	import { ArrowDown, ArrowUp, CirclePlus, Trash } from 'lucide-svelte';
	import { onMount } from 'svelte';
	import { toast } from 'svelte-sonner';

	type LegacyOptions = {
		isControlCount?: boolean;
		minCount?: number;
		maxCount?: number;
	};

	export let options: LegacyOptions | MemberQuestionOptionsV2;
	export let isEditing: boolean;
	export let required: boolean;
	export let questionId = '';

	let hasAnswers = false;
	let newFieldType: MemberFieldType = 'text';

	$: v2 = isMemberOptionsV2(options) ? options : null;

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

	function changeMemberType(memberType: MemberType) {
		if (hasAnswers || v2?.memberType === memberType) return;
		options = createMemberPreset(memberType);
	}

	function upgradeLegacy() {
		if (hasAnswers) {
			toast.error('This legacy field already has applications and cannot be upgraded.');
			return;
		}
		options = createMemberPreset('student');
	}

	function updateFields(fields: MemberFieldDefinition[]) {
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
					This member schema is locked because an application already uses it. Display labels can
					still be changed.
				</div>
			{/if}

			<div class="space-y-2">
				<div class="text-sm font-medium">Member type</div>
				<div class="flex gap-2">
					<Button
						variant={v2.memberType === 'student' ? 'default' : 'outline'}
						disabled={hasAnswers}
						on:click={() => changeMemberType('student')}>Student</Button
					>
					<Button
						variant={v2.memberType === 'teacher' ? 'default' : 'outline'}
						disabled={hasAnswers}
						on:click={() => changeMemberType('teacher')}>Teacher</Button
					>
				</div>
			</div>

			<div class="space-y-2">
				<div class="text-sm font-medium">Columns</div>
				{#each v2.fields as field, fieldIndex (field.id)}
					<div class="rounded-md border p-3">
						<div class="flex items-center gap-2">
							<div class="min-w-0 flex-1">
								<Input
									bind:value={field.label}
									placeholder={getMemberFieldLabel(field, v2.memberType)}
								/>
							</div>
							<span class="w-24 text-xs text-muted-foreground">{field.type}</span>
							{#if !field.builtIn}
								<div class="flex items-center gap-1 text-xs">
									<Checkbox bind:checked={field.required} disabled={hasAnswers} /> Required
								</div>
							{:else}
								<span class="text-xs text-muted-foreground">Required preset</span>
							{/if}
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
										<Input bind:value={choice.label} />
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

				<div class="flex items-center gap-2">
					<select
						bind:value={newFieldType}
						disabled={hasAnswers}
						class="h-9 rounded-md border bg-background px-3 text-sm"
					>
						<option value="text">Text</option>
						<option value="select">Dropdown</option>
						<option value="boolean">Yes / No</option>
					</select>
					<Button variant="outline" disabled={hasAnswers} on:click={addCustomField}>
						<CirclePlus size="16" /> Add custom column
					</Button>
				</div>
			</div>

			<div class="flex items-center gap-2">
				<Checkbox bind:checked={v2.isControlCount} disabled={hasAnswers} />
				<span>{m.control_member_count()}</span>
				{#if v2.isControlCount}
					<Input
						type="number"
						bind:value={v2.minCount}
						class="h-8 w-20"
						min="0"
						disabled={hasAnswers}
					/>
					<span>to</span>
					<Input
						type="number"
						bind:value={v2.maxCount}
						class="h-8 w-20"
						min="0"
						disabled={hasAnswers}
					/>
				{/if}
			</div>
		{/if}

		<div class="overflow-x-auto rounded-md border">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						{#each v2.fields as field}
							<Table.Head class="whitespace-nowrap">
								{getMemberFieldLabel(field, v2.memberType)}
							</Table.Head>
						{/each}
					</Table.Row>
				</Table.Header>
			</Table.Root>
		</div>

		{#if !isEditing}
			<span class="text-xs text-muted-foreground">
				{v2.memberType === 'student' ? 'Student members' : 'Teacher members'} ·
				{required ? m.required() : m.optional()}
				{#if v2.isControlCount} · {v2.minCount}–{v2.maxCount}{/if}
			</span>
		{/if}
	</div>
{:else}
	<div class="space-y-4">
		<div class="rounded-md border p-3 text-sm">
			<div class="font-medium">Legacy member field</div>
			<div class="text-muted-foreground">
				Existing member columns and saved responses will continue to use the original format.
			</div>
			{#if isEditing}
				<Button class="mt-3" variant="outline" disabled={hasAnswers} on:click={upgradeLegacy}>
					Upgrade to flexible Student field
				</Button>
			{/if}
		</div>
		{#if isEditing}
			<div class="flex items-center gap-2">
				<Checkbox bind:checked={options.isControlCount} disabled={hasAnswers} />
				<span>{m.control_member_count()}</span>
				{#if options.isControlCount}
					<Input
						type="number"
						bind:value={options.minCount}
						class="h-8 w-20"
						min="0"
						disabled={hasAnswers}
					/>
					<span>to</span>
					<Input
						type="number"
						bind:value={options.maxCount}
						class="h-8 w-20"
						min="0"
						disabled={hasAnswers}
					/>
				{/if}
			</div>
		{/if}
	</div>
{/if}
