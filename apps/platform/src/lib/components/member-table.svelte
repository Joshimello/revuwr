<script lang="ts">
	import * as Table from '$lib/components/ui/table';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import type { QuestionsResponse } from '@repo/db/types';
	import {
		getMemberDisplayValue,
		getMemberFieldLabel,
		getVisibleMemberFields,
		isMemberOptionsV2,
		type MemberFieldDefinition
	} from '@repo/form-schema';

	export let value: Record<string, unknown>[] = [];
	export let question: QuestionsResponse | undefined = undefined;

	const locale = getLocale();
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
		{ id: 'department', type: 'text', label: m.member_department(), required: true, builtIn: true },
		{ id: 'country', type: 'country', label: m.member_country(), required: true, builtIn: true }
	];
	$: options = isMemberOptionsV2(question?.options) ? question.options : null;
	$: fields = options ? getVisibleMemberFields(options) : legacyFields;
</script>

<div class="overflow-x-auto">
	<Table.Root class="border">
		<Table.Header>
			<Table.Row>
				{#each fields as field}
					<Table.Head class="whitespace-nowrap">
						{options ? getMemberFieldLabel(field, options.memberType, locale) : field.label}
					</Table.Head>
				{/each}
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#each value || [] as member}
				<Table.Row>
					{#each fields as field}
						<Table.Cell class="whitespace-nowrap">
							{options
								? getMemberDisplayValue(field, member[field.id], locale)
								: String(member[field.id] ?? '')}
						</Table.Cell>
					{/each}
				</Table.Row>
			{/each}
		</Table.Body>
	</Table.Root>
</div>
