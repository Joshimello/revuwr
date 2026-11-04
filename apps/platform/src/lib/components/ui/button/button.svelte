<script lang="ts">
	import { type Events, type Props, buttonVariants } from './index.js';
	import { cn } from '$lib/utils';

	type $$Props = Props;
	type $$Events = Events;

	let className: $$Props['class'] = undefined;
	export let variant: $$Props['variant'] = 'default';
	export let size: $$Props['size'] = 'default';
	export let href: $$Props['href'] = undefined;
	export let type: $$Props['type'] = 'button';
	export let disabled: $$Props['disabled'] = false;
	export { className as class };
</script>

{#if href}
	<a
		{...$$restProps}
		href={disabled ? undefined : href}
		aria-disabled={disabled || undefined}
		class={buttonVariants({ variant, size, class: cn(className) })}
		on:click
		on:keydown
	><slot /></a>
{:else}
	<button
		{...$$restProps}
		{type}
		{disabled}
		class={buttonVariants({ variant, size, class: cn(className) })}
		on:click
		on:keydown
	><slot /></button>
{/if}
