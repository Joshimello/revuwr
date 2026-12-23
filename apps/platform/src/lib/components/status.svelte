<script lang="ts" context="module">
	import * as m from '$lib/paraglide/messages.js';

	export const statuses: {
		[key: string]: {
			label: string;
			classes: string;
		};
	} = {
		draft: {
			get label() {
				return m.draft();
			},
			classes: 'bg-white text-black'
		},
		approved: {
			get label() {
				return m.approved();
			},
			classes: 'bg-green-500 text-white'
		},
		submitted: {
			get label() {
				return m.submitted();
			},
			classes: 'bg-blue-500 text-white'
		},
		resubmitted: {
			get label() {
				return m.resubmitted();
			},
			classes: 'bg-indigo-500 text-white'
		},
		editsRequested: {
			get label() {
				return m.edits_requested();
			},
			classes: 'bg-amber-500 text-white'
		},
		followUpRequested: {
			get label() {
				return m.follow_up_requested();
			},
			classes: 'bg-orange-500 text-white'
		},
		rejected: {
			get label() {
				return m.rejected();
			},
			classes: 'bg-red-500 text-white'
		},
		withdrawn: {
			get label() {
				return m.withdrawn();
			},
			classes: 'bg-gray-500 text-white'
		},
		trashed: {
			get label() {
				return m.trashed();
			},
			classes: 'bg-slate-700 text-white'
		}
	};
</script>

<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';

	export let type: string;
</script>

{#if statuses[type]}
	<Badge class={statuses[type].classes} variant="outline">
		{statuses[type].label}
	</Badge>
{:else}
	<Badge class="bg-gray-500 text-white">
		{m.unknown()}
	</Badge>
{/if}
