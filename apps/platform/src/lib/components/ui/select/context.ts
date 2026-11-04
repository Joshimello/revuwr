import { createContext } from 'svelte';

export type Selected = { value: string; label?: string };

export const [getSelection, setSelection] = createContext<{
	get: () => Selected | Selected[] | undefined;
	labels: Map<string, string>;
}>();
