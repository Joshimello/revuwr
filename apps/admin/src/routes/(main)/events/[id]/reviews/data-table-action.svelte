<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import type { ReviewsResponse } from '@repo/db/types';
	import { Link2, SquareMenu } from '@lucide/svelte';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import { statuses, default as Status } from '$lib/components/status.svelte';
	import { api } from '$lib/data/client';
	import * as Dialog from '$lib/components/ui/dialog';
	import { toast } from 'svelte-sonner';
	import { PUBLIC_PLATFORM_URL } from '$app/env/public';
	import { Label } from '$lib/components/ui/label';
	import { Input } from '$lib/components/ui/input';
	import DatePicker from '$lib/components/date-picker.svelte';
	import { fromDate } from '@internationalized/date';
	import * as m from '$lib/paraglide/messages.js';
	import { reviewRequests } from './stores';

	export let record: ReviewsResponse;

	const handleChangeStatus = async (status: string) => {
		try {
			record.status = status;
			await api.update('reviews', record.id, {
				status: status
			});
			toast.success('Status updated');
			$reviewRequests = $reviewRequests;
		} catch (err) {
			if (err instanceof Error) {
				toast.error(err.message);
			} else {
				toast.error('An error occurred');
			}
		}
	};

	let editDetailsOpen = false;
	let newReviewerEmail = '';
	let newReviewEndDate: Date | null = null;

	const saveEditDetails = async () => {
		try {
			await api.update('reviews', record.id, {
				reviewerEmail: newReviewerEmail,
				endDate: newReviewEndDate
			});
			toast.success('Details updated');
			editDetailsOpen = false;
			record.reviewerEmail = newReviewerEmail;
			record.endDate = newReviewEndDate?.toISOString() ?? '';
			$reviewRequests = $reviewRequests;
		} catch (err) {
			if (err instanceof Error) {
				toast.error(err.message);
			} else {
				toast.error('An error occurred');
			}
		}
	};
	async function rotateLink() {
		try {
			record = await api.command<ReviewsResponse>('rotate-review', { id: record.id });
			toast.success('Review link rotated');
		} catch (error) {
			toast.error(error instanceof Error ? error.message : 'Could not rotate link');
		}
	}

</script>

<div class="flex">
	<Button
		variant="ghost"
		aria-label="Copy review link"
		size="icon"
		on:click={() => {
			navigator.clipboard.writeText(`${PUBLIC_PLATFORM_URL}/review/${record.id}?token=${record.accessToken}`);
			toast.success('Review link copied');
		}}
	>
		<Link2 size={20} class="text-muted-foreground" />
	</Button>
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
			<Button variant="ghost" size="icon" {...props}>
				<SquareMenu size={20} class="text-muted-foreground" />
			</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content>
			<DropdownMenu.Group>
				<DropdownMenu.Item href={`${PUBLIC_PLATFORM_URL}/review/${record.id}?token=${record.accessToken}`} target="_blank">
					{m.view_review()}
				</DropdownMenu.Item>
				<DropdownMenu.Item
					onSelect={() => {
						editDetailsOpen = true;
						newReviewerEmail = record.reviewerEmail;
						newReviewEndDate = new Date(record.endDate);
					}}
				>
					{m.edit_details()}
				</DropdownMenu.Item>
				<DropdownMenu.Sub>
					<DropdownMenu.SubTrigger>
						{m.edit_status()}
					</DropdownMenu.SubTrigger>
					<DropdownMenu.SubContent class="w-max">
						{#each Object.entries(statuses) as [key]}
							<DropdownMenu.Item onSelect={() => handleChangeStatus(key)}>
								<Status type={key} />
							</DropdownMenu.Item>
						{/each}
					</DropdownMenu.SubContent>
				</DropdownMenu.Sub>
			</DropdownMenu.Group>
			<DropdownMenu.Separator />
			<DropdownMenu.Item onSelect={rotateLink}>Rotate review link</DropdownMenu.Item>
			<DropdownMenu.Label class="p-0 px-2 font-mono text-xs font-normal text-muted-foreground"
				>{record.id}</DropdownMenu.Label
			>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>

<Dialog.Root bind:open={editDetailsOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>
				{m.editing_details()}
			</Dialog.Title>
		</Dialog.Header>
		<div>
			<Label>
				{m.reviewer_email()}
			</Label>
			<Input bind:value={newReviewerEmail} />
		</div>
		<div class="flex flex-col gap-1">
			<Label>
				{m.end_date()}
			</Label>
			<DatePicker
				value={newReviewEndDate ? fromDate(newReviewEndDate, 'Asia/Singapore') : undefined}
				onValueChange={(v) => {
					newReviewEndDate = v?.toDate('Asia/Singapore') ?? null;
				}}
			/>
		</div>
		<Dialog.Footer>
			<Button on:click={saveEditDetails}>
				{m.save()}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
