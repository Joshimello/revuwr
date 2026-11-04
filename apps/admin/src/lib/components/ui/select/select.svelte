<script lang="ts">
	import { Select } from 'bits-ui';
	import { setSelection, type Selected } from './context.js';

	type Props = Omit<Extract<Select.RootProps, { type: 'single' }>, 'type' | 'value' | 'onValueChange'> & {
		selected?: Selected | Selected[];
		multiple?: boolean;
		onSelectedChange?: (selected: Selected | undefined) => void;
	};

	let {
		selected = $bindable(),
		open = $bindable(false),
		multiple = false,
		onSelectedChange,
		...props
	}: Props = $props();

	const labels = new Map<string, string>();
	setSelection({ get: () => selected, labels });

	function option(value: string): Selected {
		return { value, label: labels.get(value) || value };
	}

	function selectOne(value: string) {
		const next = value ? option(value) : undefined;
		selected = next;
		onSelectedChange?.(next);
	}
</script>

{#if multiple}
	<Select.Root {...props} type="multiple" bind:open
		value={Array.isArray(selected) ? selected.map((item) => item.value) : []}
		onValueChange={(values) => (selected = values.map(option))}
	/>
{:else}
	<Select.Root {...props} type="single" bind:open
		value={Array.isArray(selected) ? '' : selected?.value ?? ''}
		onValueChange={selectOne}
	/>
{/if}
