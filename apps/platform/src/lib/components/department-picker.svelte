<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Command from '$lib/components/ui/command/index.js';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';
	import { departments } from '$lib/consts/departments';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import { cn } from '$lib/utils.js';
	import CaretSort from '@lucide/svelte/icons/chevrons-up-down';
	import Check from '@lucide/svelte/icons/check';

	let open = false;
	export let value: string = '';
	export let lang: 'en' | 'zh' = getLocale();
	export let onDepartmentChange: ((value: string) => void) | undefined = undefined;

	// Internal ID tracking to maintain selection state
	let selectedId: string = '';

	$: {
		// Initialize or update selectedId when value changes
		const matchingDept = departments.find((f) => f.name_zh === value);
		if (matchingDept) {
			selectedId = matchingDept.code;
		} else if (departments.length > 0 && !selectedId && value) {
			// Try to find a department by ID for backward compatibility
			const deptById = departments.find((f) => f.code === value);
			if (deptById) {
				selectedId = deptById.code;
				// Update the exported value to be name_zh
				value = deptById.name_zh;
			}
		}
	}

	$: selectedValue =
		departments.find((f) => f.code === selectedId)?.[`name_${lang}`] ?? m.department_picker_select_placeholder();

	function closePicker() {
		open = false;
		if (onDepartmentChange) {
			onDepartmentChange(value);
		}
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
		<Button
			{...props}
			variant="outline"
			role="combobox"
			aria-expanded={open}
			class="flex w-full justify-between overflow-hidden"
		>
			{selectedValue}
			<CaretSort class="ml-2 h-4 w-4 shrink-0 opacity-50" />
		</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content class="p-0">
		<Command.Root>
			<Command.Input placeholder={m.department_picker_search_placeholder()} class="h-9" />
			<Command.Empty>{m.department_picker_none_found()}</Command.Empty>
			<Command.Group>
				<ScrollArea class="h-48">
					{#each departments as department}
						<Command.Item
							value={`${department.code} ${department.name_en} ${department.name_zh}`}
							onSelect={() => {
								selectedId = department.code;
								value = department.name_zh;
								closePicker();
							}}
						>
							<Check
								class={cn(
									'mr-2 h-4 w-4 shrink-0',
									selectedId !== department.code && 'text-transparent'
								)}
							/>
							<div class="flex items-center gap-2">
								<span class="text-sm font-bold">{department.code}</span>
								<span>{department[`name_${lang}`]}</span>
							</div>
						</Command.Item>
					{/each}
				</ScrollArea>
			</Command.Group>
		</Command.Root>
	</Popover.Content>
</Popover.Root>
