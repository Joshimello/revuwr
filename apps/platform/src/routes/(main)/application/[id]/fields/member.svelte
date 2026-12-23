<script lang="ts">
	import { createPageStore } from '$lib/page-store';
	const page = createPageStore();
	import CollegePicker from '$lib/components/college-picker.svelte';
	import CountryPicker from '$lib/components/country-picker.svelte';
	import DepartmentPicker from '$lib/components/department-picker.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import * as Table from '$lib/components/ui/table';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime';
	import type { QuestionsResponse } from '@repo/db/types';
	import {
		getMemberDisplayValue,
		getMemberFieldLabel,
		getVisibleMemberFields,
		isMemberOptionsV2,
		memberRowFromProfile,
		memberTypeMatchesOccupation,
		validateMemberAnswer,
		type MemberAnswerRowV2,
		type MemberFieldDefinition,
		type MemberQuestionOptionsV2
	} from '@repo/form-schema';
	import { CirclePlus, Edit, Trash } from '@lucide/svelte';
	import { onMount } from 'svelte';

	export let question: QuestionsResponse;
	export let disabled = false;
	export let value: MemberAnswerRowV2[] | null | undefined;

	type LegacyOptions = { isControlCount?: boolean; minCount?: number; maxCount?: number };
	const rawOptions = question.options as LegacyOptions | MemberQuestionOptionsV2;
	const v2Options = isMemberOptionsV2(rawOptions) ? rawOptions : null;
	const legacyFields: MemberFieldDefinition[] = [
		{ id: 'name', type: 'text', label: m.member_name(), required: true, builtIn: true },
		{
			id: 'username',
			type: 'text',
			label: m.member_student_staff_id(),
			required: true,
			builtIn: true
		},
		{ id: 'email', type: 'email', label: m.member_email(), required: true, builtIn: true },
		{ id: 'phone', type: 'phone', label: m.member_phone(), required: true, builtIn: true },
		{
			id: 'department',
			type: 'college',
			label: m.member_department(),
			required: true,
			builtIn: true
		},
		{ id: 'country', type: 'country', label: m.member_country(), required: true, builtIn: true }
	];
	const fields = v2Options ? getVisibleMemberFields(v2Options) : legacyFields;
	const identifierField = v2Options ? 'identifier' : 'username';
	const locale = getLocale() === 'en' ? 'en' : 'zh';
	const { user } = $page.data;

	let newMember: MemberAnswerRowV2 = emptyRow();
	let open = false;
	let editIndex = -1;

	function emptyRow(): MemberAnswerRowV2 {
		return Object.fromEntries(
			fields.map((field) => [field.id, field.type === 'boolean' ? '' : ''])
		);
	}

	function fieldLabel(field: MemberFieldDefinition): string {
		return v2Options
			? getMemberFieldLabel(field, v2Options.memberType, locale)
			: (field.label ?? field.id);
	}

	function displayValue(field: MemberFieldDefinition, row: MemberAnswerRowV2): string {
		return v2Options
			? getMemberDisplayValue(field, row[field.id], locale)
			: String(row[field.id] ?? '');
	}

	function legacyValid(): [boolean, string] {
		const options = rawOptions as LegacyOptions;
		if (value == null || disabled) return [false, ''];
		if (options.isControlCount && value.length < (options.minCount ?? 0)) {
			return [false, `Please add at least ${options.minCount ?? 0} members`];
		}
		if (options.isControlCount && value.length > (options.maxCount ?? Number.POSITIVE_INFINITY)) {
			return [false, `Please add at most ${options.maxCount} members`];
		}
		if (question.required && value.length === 0) return [false, 'Please add at least one member'];
		return [true, ''];
	}

	export const checkValid = (): [boolean, string] => {
		if (!v2Options) return legacyValid();
		const result = validateMemberAnswer(v2Options, value, question.required);
		return [result.valid, result.error?.message ?? ''];
	};

	$: rowValidation = v2Options
		? validateMemberAnswer(
				{ ...v2Options, isControlCount: false, minCount: 0, maxCount: 0 },
				[newMember],
				true
			)
		: { valid: legacyFields.every((field) => String(newMember[field.id] ?? '').trim()) };
	$: duplicateIdentifier =
		value?.some(
			(member, index) =>
				member[identifierField] === newMember[identifierField] && index !== editIndex
		) ?? false;
	$: rowIsValid = rowValidation.valid && !duplicateIdentifier;
	$: firstRowIsApplicant =
		Boolean(value?.length) &&
		value?.[0]?.[identifierField] === user.username &&
		(!v2Options || memberTypeMatchesOccupation(v2Options.memberType, user.occupation));

	onMount(() => {
		if (value != null) return;
		if (v2Options) {
			value = memberTypeMatchesOccupation(v2Options.memberType, user.occupation)
				? [memberRowFromProfile(v2Options, user as Record<string, unknown>)]
				: [];
		} else {
			value = [
				{
					name: user.name,
					username: user.username,
					email: user.email,
					phone: user.phone,
					department: user.department,
					country: ''
				}
			];
		}
	});

	function startAdd() {
		editIndex = -1;
		newMember = emptyRow();
		open = true;
	}

	function handleEdit(index: number) {
		if (!value) return;
		editIndex = index;
		newMember = { ...value[index] };
		open = true;
	}

	function handleSaveRow() {
		if (!rowIsValid) return;
		if (editIndex >= 0 && value) {
			value[editIndex] = { ...newMember };
			value = [...value];
		} else {
			value = [...(value ?? []), { ...newMember }];
		}
		open = false;
		editIndex = -1;
		newMember = emptyRow();
	}

	function setBoolean(fieldId: string, rawValue: string) {
		newMember = {
			...newMember,
			[fieldId]: rawValue === '' ? '' : rawValue === 'true'
		};
	}

	function handleBooleanChange(fieldId: string, event: Event) {
		setBoolean(fieldId, (event.currentTarget as HTMLSelectElement).value);
	}

	function setString(fieldId: string, selected: string) {
		newMember = { ...newMember, [fieldId]: selected };
	}
</script>

{#if value}
	<div class="rounded-md border">
		<div class="overflow-x-auto">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						{#each fields as field}
							<Table.Head class="min-w-24 align-bottom">{fieldLabel(field)}</Table.Head>
						{/each}
						<Table.Head></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each value as member, index}
						<Table.Row>
							{#each fields as field}
								<Table.Cell class="min-w-24 break-words">{displayValue(field, member)}</Table.Cell>
							{/each}
							<Table.Cell>
								<div class="flex items-center gap-1">
									<Button {disabled} size="icon" variant="ghost" on:click={() => handleEdit(index)}>
										<Edit size={16} />
									</Button>
									{#if !(index === 0 && firstRowIsApplicant)}
										<Button
											{disabled}
											size="icon"
											variant="ghost"
											on:click={() => (value = value?.filter((_, rowIndex) => rowIndex !== index))}
										>
											<Trash size={16} />
										</Button>
									{/if}
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>

		<div class="flex justify-center border-t p-1">
			<Button {disabled} variant="ghost" class="w-full" on:click={startAdd}>
				<CirclePlus size={16} />
				{m.member_add_member_button()}
			</Button>
		</div>
	</div>

	<Dialog.Root bind:open>
		<Dialog.Content>
			<Dialog.Header>
				<Dialog.Title
					>{editIndex >= 0 ? m.member_edit_title() : m.member_add_member_button()}</Dialog.Title
				>
				<Dialog.Description>
					{#if duplicateIdentifier}{m.member_id_exists()}{/if}
				</Dialog.Description>
			</Dialog.Header>
			<div class="grid grid-cols-1 gap-3 md:grid-cols-2">
				{#each fields as field}
					<div class:md:col-span-2={['college', 'department', 'country'].includes(field.type)}>
						<Label>{fieldLabel(field)}{field.required ? ' *' : ''}</Label>
						{#if field.type === 'college'}
							<CollegePicker
								value={String(newMember[field.id] ?? '')}
								onCollegeChange={(selected) => setString(field.id, selected)}
							/>
						{:else if field.type === 'department'}
							<DepartmentPicker
								value={String(newMember[field.id] ?? '')}
								lang={locale}
								onDepartmentChange={(selected) => setString(field.id, selected)}
							/>
						{:else if field.type === 'country'}
							<CountryPicker
								value={String(newMember[field.id] ?? '')}
								lang={locale}
								onCountryChange={(selected) => setString(field.id, selected)}
							/>
						{:else if field.type === 'select'}
							<select
								bind:value={newMember[field.id]}
								class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
							>
								<option value="">{m.select_placeholder()}</option>
								{#each field.choices ?? [] as choice}
									<option value={choice.id}>{choice.label}</option>
								{/each}
							</select>
						{:else if field.type === 'boolean'}
							<select
								value={newMember[field.id] === '' ? '' : String(newMember[field.id])}
								on:change={(event) => handleBooleanChange(field.id, event)}
								class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
							>
								<option value="">{m.select_placeholder()}</option>
								<option value="true">{m.option_yes()}</option>
								<option value="false">{m.option_no()}</option>
							</select>
						{:else}
							<Input
								type={field.type === 'email' ? 'email' : 'text'}
								bind:value={newMember[field.id]}
							/>
						{/if}
					</div>
				{/each}
				<Button class="mt-3 md:col-span-2" disabled={!rowIsValid} on:click={handleSaveRow}>
					{editIndex >= 0 ? m.member_update_member_button() : m.member_add_member_button()}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}
