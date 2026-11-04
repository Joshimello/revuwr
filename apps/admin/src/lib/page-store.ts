import { page as state } from '$app/state';
import { toStore } from 'svelte/store';

// A snapshot lets legacy reactive statements update after client navigation.
export function createPageStore() {
	return toStore(() => ({ data: state.data, params: state.params, url: state.url }));
}
