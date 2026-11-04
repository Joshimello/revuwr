import { createContext } from 'svelte';

export type Selected<T extends string = string> = { value: T; label?: string };

export const [getSelection, setSelection] = createContext<{
	get: () => Selected | Selected[] | undefined;
	labels: Map<string, string>;
}>();
