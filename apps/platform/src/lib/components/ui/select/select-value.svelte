<script lang="ts">
	import { getSelection } from './context.js';

	let { placeholder = '' }: { placeholder?: string } = $props();
	const selection = getSelection();
	const selected = $derived(selection.get());
	const label = $derived(Array.isArray(selected)
		? selected.map((item) => item.label ?? item.value).join(', ')
		: selected?.label ?? selected?.value);
</script>

<span data-slot="select-value">{label || placeholder}</span>
