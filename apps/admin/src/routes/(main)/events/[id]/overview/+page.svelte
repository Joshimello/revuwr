<script lang="ts">
	import { createPageStore } from '$lib/page-store';
	const page = createPageStore();
	import { PUBLIC_BASE_PATH } from '$app/env/public';
	import { Button } from '$lib/components/ui/button';
	import * as m from '$lib/paraglide/messages.js';
	import { ChevronLeft } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import { writable } from 'svelte/store';
	import DataTable from './data-table.svelte';
	import { refreshReviewRequests } from './methods';
	import { event, reviewRequests } from './stores';
	import type { ReviewedApplication } from './types';

	$: reviewApplications = (() => {
		const byApplication = new Map<string, ReviewedApplication>();
		for (const request of $reviewRequests) {
			for (const application of request.expand?.applications ?? []) {
				let entry = byApplication.get(application.id);
				if (!entry) {
					entry = { application, reviews: [] };
					byApplication.set(application.id, entry);
				}
				const review = request.review?.[application.id];
				entry.reviews.push({
					reviewId: request.id,
					reviewer: request.reviewerEmail,
					status: review?.status,
					comment: review?.comment,
					files: review?.files ?? []
				});
			}
		}
		return writable([...byApplication.values()]);
	})();

	onMount(() => {
		const { id } = $page.params;
		if (id) void refreshReviewRequests(id);
	});
</script>

<div class="flex items-center gap-4">
	<Button
		variant="outline"
		size="icon"
		class="h-7 w-7"
		href={`${PUBLIC_BASE_PATH}/events/${$page.params.id}`}
	>
		<ChevronLeft class="h-4 w-4" />
		<span class="sr-only">Back</span>
	</Button>
	<h1 class="text-lg font-semibold md:text-2xl">
		{m.review_applications_overview()}
	</h1>
</div>

{#if $reviewApplications.length > 0 && $event}
	{#key reviewApplications}
		<div class="flex">
			<div class="w-0 flex-1 overflow-auto">
				<DataTable data={reviewApplications} event={$event} />
			</div>
		</div>
	{/key}
{:else}
	{m.no_review_requests_yet()}
{/if}
