<script lang="ts">
	import { base } from '$lib/base-path';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { createPageStore } from '$lib/page-store';
	const page = createPageStore();
	import ResponseRenderer from '$lib/components/response-renderer.svelte';
	import Status from '$lib/components/status.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import * as Table from '$lib/components/ui/table';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import { m } from '$lib/paraglide/messages.js';
	import { getLocale } from '$lib/paraglide/runtime.js';
	import { fileUrl } from '$lib/data/client';
	import type { QuestionsResponse } from '@repo/db/types';
	import {
		Check,
		Download,
		FileCheck2,
		FileClock,
		FileIcon,
		FileSearch2,
		FileX2,
		MessageCircle,
		PencilLine,
		X
	} from '@lucide/svelte';
	import { toast } from 'svelte-sonner';
	import type { ExpandedReviewsResponse } from '../../(main)/application/[id]/types';

	type ExpandedApplication = ExpandedReviewsResponse['expand']['applications'][number];

	let reviewRequest: ExpandedReviewsResponse | undefined = undefined;
	export let data;
	({ reviewRequest } = data);

	if (reviewRequest) {
		reviewRequest = {
			...reviewRequest,
			expand: reviewRequest.expand || { applications: [] },
			applications: reviewRequest.applications || [],
			review: reviewRequest.review || {}
		};
	}

	let openedStatus: null | string = null;
	let openedApplication: ExpandedApplication | null = null;

	let viewOpen = false;
	let submitOpen = false;
	let decisionOpen = false;

	function actionReview(record: unknown) {
		return record as ExpandedReviewsResponse | undefined;
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{m.review_greeting({ email: reviewRequest?.reviewerEmail ?? '' })}</Card.Title>
		<Card.Description>
			{m.review_intro({ count: reviewRequest?.applications.length ?? 0 })}
			{#if reviewRequest?.endDate}
				{m.review_closes_on({
					date: new Date(reviewRequest.endDate).toLocaleDateString(
						getLocale() === 'zh' ? 'zh-TW' : 'en-US',
						{ year: 'numeric', month: 'long', day: 'numeric' }
					)
				})}
			{/if}
			{m.review_thanks()}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="flex flex-col gap-1">
			{m.review_tips()}
			<div class="flex gap-2 text-sm text-muted-foreground">
				<Button class="h-5 w-5 bg-green-500" size="icon" disabled><Check size={16} /></Button>
				→ {m.review_tip_approve()}
			</div>
			<div class="flex gap-2 text-sm text-muted-foreground">
				<Button class="h-5 w-5 bg-amber-500" size="icon" disabled><PencilLine size={16} /></Button>
				→ {m.review_tip_edits()}
			</div>
			<div class="flex gap-2 text-sm text-muted-foreground">
				<Button class="h-5 w-5 bg-red-500" size="icon" disabled><X size={16} /></Button>
				→ {m.review_tip_reject()}
			</div>
			<span class="flex items-center gap-2 pl-0.5 text-sm text-muted-foreground">
				<MessageCircle size={16} />
				{m.review_tip_comment()}
			</span>
			<span class="flex items-center gap-2 pl-0.5 text-sm text-muted-foreground">
				<Download size={16} />
				{m.review_tip_download()}
			</span>
		</div>

		<div class="mt-6 flex justify-end">
			<Button variant="outline" href={`${base}/review/${$page.params.id}/export`} target="_blank">
				{m.review_download_all()}
			</Button>
		</div>
	</Card.Content>
</Card.Root>

{#if reviewRequest?.review}
	<Card.Root class="mt-2">
		<Card.Header>
			<Card.Title>
				<div class="flex flex-wrap items-center gap-1">
					<Badge class="bg-lime-100 text-lime-600" variant="outline">
						{Object.values(reviewRequest?.review || {}).filter((i) => i.status === 'approved')
							.length}
						<FileCheck2 class="ml-1" size={14} />
						<span class="ml-1 font-normal">{m.approved()}</span>
					</Badge>
					<Badge class="bg-orange-100 text-orange-600" variant="outline">
						{Object.values(reviewRequest?.review || {}).filter((i) => i.status === 'editsRequested')
							.length}
						<FileSearch2 class="ml-1" size={14} />
						<span class="ml-1 font-normal">{m.review_requested_edits()}</span>
					</Badge>
					<Badge class="bg-red-100 text-red-500" variant="outline">
						{Object.values(reviewRequest?.review || {}).filter((i) => i.status === 'rejected')
							.length}
						<FileX2 class="ml-1" size={14} />
						<span class="ml-1 font-normal">{m.rejected()}</span>
					</Badge>
					<Badge class="bg-sky-100 text-sky-500" variant="outline">
						{(reviewRequest?.applications || []).filter(
							(i) => !Object.keys(reviewRequest?.review || {}).includes(i)
						).length}
						<FileClock class="ml-1" size={14} />
						<span class="ml-1 font-normal">{m.review_unreviewed()}</span>
					</Badge>
				</div>
			</Card.Title>
		</Card.Header>
		<Card.Content>
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-44">{m.review_serial()}</Table.Head>
						<Table.Head>{m.create_application_status()}</Table.Head>
						<Table.Head>{m.review_comment()}</Table.Head>
						<Table.Head>{m.review_files()}</Table.Head>
						<Table.Head class="w-0">{m.create_application_view()}</Table.Head>
						<Table.Head class="w-0 text-end">{m.create_application_actions()}</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each reviewRequest?.expand?.applications || [] as application}
						<Table.Row>
							<!-- Serial ID -->

							<Table.Cell class="font-mono font-medium">
								{#if application.serial}
									{application.expand?.event.responsePrefix}{application.serial
										.toString()
										.padStart(3, '0')}
								{:else}
									{application.id}
								{/if}
							</Table.Cell>

							<!-- Status -->

							<Table.Cell>
								{#if reviewRequest.review?.[application.id]}
									<Status type={reviewRequest.review?.[application.id]?.status} />
								{:else}
									<Badge variant="outline">{m.review_unreviewed()}</Badge>
								{/if}
							</Table.Cell>

							<!-- Comment -->

							<Table.Cell class="line-clamp-4">
								{reviewRequest.review?.[application.id]?.comment ?? ''}
							</Table.Cell>

							<!-- Files -->

							<Table.Cell>
								{#each reviewRequest?.review?.[application.id]?.files || [] as file}
									<Button
										size="icon"
										variant="outline"
										href={fileUrl(file.collectionId, file.recordId, file.file)}
										target="_blank"
									>
										<FileIcon />
									</Button>
								{/each}
							</Table.Cell>

							<!-- View -->

							<Table.Cell>
								<Button
									variant="outline"
									on:click={() => {
										viewOpen = true;
										openedApplication = application;
									}}
								>
									{m.review_view_application()}
								</Button>
							</Table.Cell>

							<!-- Actions -->

							<Table.Cell>
								<div class="flex justify-end gap-1">
									<Tooltip.Root>
										<Tooltip.Trigger>
											{#snippet child({ props })}
											<Button
													{...props}
												size="icon"
												class="bg-red-500 hover:bg-red-700"
												on:click={() => {
													openedStatus = 'rejected';
													decisionOpen = true;
													openedApplication = application;
												}}
											>
												<X size={16} />
											</Button>
											{/snippet}
										</Tooltip.Trigger>
										<Tooltip.Content class="bg-black">
											<p>{m.review_tip_reject()}</p>
										</Tooltip.Content>
									</Tooltip.Root>

									<Tooltip.Root>
										<Tooltip.Trigger>
											{#snippet child({ props })}
											<Button
													{...props}
												size="icon"
												class="bg-amber-500 hover:bg-amber-700"
												on:click={() => {
													openedStatus = 'editsRequested';
													decisionOpen = true;
													openedApplication = application;
												}}
											>
												<PencilLine size={16} />
											</Button>
											{/snippet}
										</Tooltip.Trigger>
										<Tooltip.Content class="bg-black">
											<p>{m.review_request_edits()}</p>
										</Tooltip.Content>
									</Tooltip.Root>

									<Tooltip.Root>
										<Tooltip.Trigger>
											{#snippet child({ props })}
											<Button
													{...props}
												size="icon"
												class="bg-green-500 hover:bg-green-700"
												aria-label={m.review_approve()}
												on:click={() => {
													openedStatus = 'approved';
													decisionOpen = true;
													openedApplication = application;
												}}
											>
												<Check size={16} />
											</Button>
											{/snippet}
										</Tooltip.Trigger>
										<Tooltip.Content class="bg-black">
											<p>{m.review_approve()}</p>
										</Tooltip.Content>
									</Tooltip.Root>
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</Card.Content>
		<Card.Footer class="flex justify-end">
			<Button
				on:click={() => {
					submitOpen = true;
				}}
			>
				{m.review_submit()}
			</Button>
		</Card.Footer>
	</Card.Root>

	<Dialog.Root bind:open={decisionOpen}>
		<Dialog.Content>
			<form
				method="POST"
				action="?/review"
				enctype="multipart/form-data"
				use:enhance={() => {
					return async ({ result }) => {
						if (result.type === 'success') {
							const updated = actionReview(result.data?.record);
							if (updated && reviewRequest && openedApplication && openedStatus) {
								reviewRequest = {
									...reviewRequest,
									review: {
										...reviewRequest.review,
										[openedApplication.id]: {
											status: openedStatus,
											comment: updated.review?.[openedApplication.id]?.comment || '',
											files: updated.review?.[openedApplication.id]?.files || []
										}
									}
								};
							}

							if (openedStatus === 'rejected') {
								toast.success(m.review_rejected_toast());
							} else if (openedStatus === 'editsRequested') {
								toast.success(m.review_edits_toast());
							} else if (openedStatus === 'approved') {
								toast.success(m.review_approved_toast());
							}

							decisionOpen = false;
							openedStatus = null;
							openedApplication = null;
						} else if (result.type === 'failure') {
							toast.error(String(result.data?.message || m.review_save_failed()));
						} else {
							toast.error(m.error_generic());
						}
					};
				}}
			>
				<Dialog.Header>
					<Dialog.Title
						class={`${
							openedStatus === 'rejected'
								? 'text-red-500'
								: openedStatus === 'editsRequested'
									? 'text-amber-500'
									: 'text-green-500'
						}`}
					>
						{#if openedStatus === 'rejected'}
							{m.review_rejecting()}
						{:else if openedStatus === 'editsRequested'}
							{m.review_requesting_edits()}
						{:else if openedStatus === 'approved'}
							{m.review_approving()}
						{/if}
						<span class="font-mono">
							{#if openedApplication?.serial}
								{openedApplication?.expand?.event.responsePrefix}{openedApplication.serial
									.toString()
									.padStart(3, '0')}
							{:else}
								{openedApplication?.id}
							{/if}
						</span>
					</Dialog.Title>
					<Dialog.Description>
						{#if openedStatus === 'rejected'}
							{m.review_reject_description()}
						{:else if openedStatus === 'editsRequested'}
							{m.review_edits_description()}
						{:else if openedStatus === 'approved'}
							{m.review_approve_description()}
						{/if}
					</Dialog.Description>
				</Dialog.Header>
				<div class="pb-4">
					<input type="hidden" name="applicationId" value={openedApplication?.id} />
					<input type="hidden" name="action" value={openedStatus} />
					<Label>{m.review_comment()}</Label>
					<Textarea name="comment" />
					<div class="mt-2" />
					<Label>{m.review_attach_file()}</Label>
					<Input type="file" multiple name="files" />
				</div>
				<Dialog.Footer>
					<Button
						type="button"
						variant="outline"
						on:click={() => {
							decisionOpen = false;
							openedStatus = null;
							openedApplication = null;
						}}
					>
						{m.button_cancel()}
					</Button>

					<Button
						type="submit"
						class={`${
							openedStatus === 'rejected'
								? 'bg-red-500'
								: openedStatus === 'editsRequested'
									? 'bg-amber-500'
									: 'bg-green-500'
						}`}
					>
						{#if openedStatus === 'rejected'}
							{m.review_reject_application()}
						{:else if openedStatus === 'editsRequested'}
							{m.review_request_edits_title()}
						{:else if openedStatus === 'approved'}
							{m.review_approve_application()}
						{/if}
					</Button>
				</Dialog.Footer>
			</form>
		</Dialog.Content>
	</Dialog.Root>

	<Dialog.Root bind:open={viewOpen}>
		<Dialog.Content class="max-h-screen p-0">
			<Dialog.Header class="p-4 pb-0">
				<Dialog.Title>
					{m.review_application()}
					<span class="font-mono">
						{#if openedApplication?.serial}
							{openedApplication?.expand?.event.responsePrefix}{openedApplication.serial
								.toString()
								.padStart(3, '0')}
						{:else}
							{openedApplication?.id}
						{/if}
					</span>
				</Dialog.Title>
			</Dialog.Header>
			<ScrollArea class="flex max-h-[calc(100vh-6rem)] flex-col gap-2 p-4">
				{#if reviewRequest?.shareResponder}
					<div class="pb-6">
						<Label>{m.review_responder_name()}</Label>
						<div class="text-sm text-muted-foreground">
							<span>{openedApplication?.expand?.responder?.name}</span>
						</div>
						<Label>{m.review_responder_email()}</Label>
						<div class="text-sm text-muted-foreground">
							<span>{openedApplication?.expand?.responder?.email}</span>
						</div>
					</div>
				{/if}

				{#each openedApplication?.expand?.response || [] as answer}
					<div class="mb-2 text-sm leading-none">
						<span class="text-muted-foreground">{@html answer.expand?.question.title}</span>
						<ResponseRenderer data={answer} />
					</div>
				{/each}
			</ScrollArea>
		</Dialog.Content>
	</Dialog.Root>

	<Dialog.Root bind:open={submitOpen}>
		<Dialog.Content>
			<Dialog.Header>
				<Dialog.Title>{m.review_submitting()}</Dialog.Title>
				<Dialog.Description>
					{m.review_submit_description()}
				</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer>
				<Button
					variant="outline"
					on:click={() => {
						submitOpen = false;
					}}
				>
					{m.button_cancel()}
				</Button>
				<form
					method="POST"
					action="?/submit"
					use:enhance={() => {
						return async ({ result }) => {
							if (result.type === 'success') {
								toast.success(m.review_submitted_toast());
								goto(base + '/review/completed');
							} else if (result.type === 'failure') {
								toast.error(String(result.data?.message || m.review_save_failed()));
							} else {
								toast.error(m.error_generic());
							}
						};
					}}
				>
					<Button type="submit">{m.review_submit()}</Button>
				</form>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
{/if}
