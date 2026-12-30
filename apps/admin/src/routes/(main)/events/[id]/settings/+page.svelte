<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { createPageStore } from '$lib/page-store';
	const page = createPageStore();
	import { PUBLIC_BASE_PATH } from '$app/env/public';
	import { setBreadcrumbs } from '$lib/breadcrumbs.js';
	import DatePicker from '$lib/components/date-picker.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import * as Select from '$lib/components/ui/select';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as m from '$lib/paraglide/messages.js';
	import { api, fileUrl } from '$lib/data/client';
	import { fromDate } from '@internationalized/date';
	import { ChevronLeft } from '@lucide/svelte';
	import { toast } from 'svelte-sonner';
	import type { PageData } from './$types';
	import type { EventSettings } from './+page.ts';
	import EndEarlyButton from './end-early-button.svelte';

	export let data: PageData;

	let settings: EventSettings = { ...data.event };
	const savedSettings: Record<string, string> = Object.fromEntries(
		Object.entries(settings).map(([key, value]) => [key, JSON.stringify(value)])
	);
	let saving = false;
	let deleteConfirmation = '';

	$: if (settings.name) {
		setBreadcrumbs([
			{
				text: m.events(),
				href: `${PUBLIC_BASE_PATH}/events`
			},
			{
				text: settings.name,
				href: `${PUBLIC_BASE_PATH}/events/${$page.params.id}`
			},
			{
				text: m.settings(),
				href: `${PUBLIC_BASE_PATH}/events/${$page.params.id}/settings`
			}
		]);
	}

	const handleNumberInput = (event: InputEvent) => {
		const target = event.target as HTMLInputElement;
		const value = Number(target.value);
		settings.responseLimit = value;
	};

	const handleFileInput = async (event: InputEvent) => {
		const target = event.target as HTMLInputElement;
		if (!target.files || target.files.length <= 0) return;
		const file = target.files[0];
		try {
			const updatedEvent = await api.update('events', $page.params.id, { image: file });
			toast.success('Image uploaded successfully');
			settings.image = updatedEvent.image;
			savedSettings.image = JSON.stringify(updatedEvent.image);
			await invalidateAll();
		} catch (err) {
			if (err instanceof Error) {
				toast.error(err.message);
			} else {
				toast.error('An error occurred');
				console.error(err);
			}
		}
	};

	const handleImageRemove = async () => {
		settings.image = '';
		await handleChange();
	};

	const handleDeleteEvent = async () => {
		try {
			await api.remove('events', $page.params.id);
			toast.success('Event deleted successfully');
			goto(`${PUBLIC_BASE_PATH}/events`);
		} catch (err) {
			if (err instanceof Error) {
				toast.error(err.message);
			} else {
				toast.error('An error occurred');
				console.error(err);
			}
		}
	};

	const changedSettings = () =>
		Object.entries(settings).filter(([key, value]) => JSON.stringify(value) !== savedSettings[key]);

	// Sends only what changed, so stale values on this page never overwrite newer ones. Repeats
	// until nothing is left, so edits made while a save is running are saved too.
	const saveChanges = async (eventId: string | undefined) => {
		saving = true;
		try {
			for (let changes = changedSettings(); changes.length; changes = changedSettings()) {
				const sent = changes.map(([key, value]) => [key, JSON.stringify(value)]);
				await api.update('events', eventId, Object.fromEntries(changes));
				Object.assign(savedSettings, Object.fromEntries(sent));
				await invalidateAll();
			}
		} finally {
			saving = false;
		}
	};

	const handleChange = async () => {
		if (saving || changedSettings().length === 0) {
			return;
		}

		toast.promise(
			saveChanges($page.params.id),
			{
				loading: 'Saving changes...',
				success: 'Saved successfully',
				error: (err) => {
					if (err instanceof Error) {
						return err.message;
					} else {
						console.error(err);
						return 'An error occurred';
					}
				}
			}
		);
	};

	const handleEventEnded = async () => {
		await invalidateAll();
	};
</script>

<div class="flex items-center gap-4">
	<Button
		variant="outline"
		size="icon"
		class="h-7 w-7"
		href="{PUBLIC_BASE_PATH}/events/{$page.params.id}"
	>
		<ChevronLeft class="h-4 w-4" />
		<span class="sr-only">
			{m.back()}
		</span>
	</Button>
	<h1 class="text-lg font-semibold md:text-2xl">
		{m.editing_event_settings()}
	</h1>
</div>

<span class="text-sm text-gray-400">
	{m.changes_will_be_autosaved()}
</span>

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>
			{m.event_details()}
		</Card.Title>
		<Card.Description></Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="grid gap-3">
				<Label for="name">
					{m.name()}
				</Label>
				<Input
					id="name"
					type="text"
					class="w-full"
					bind:value={settings.name}
					on:blur={handleChange}
				/>
			</div>
			<div class="grid gap-3">
				<Label for="description">
					{m.description()}
				</Label>
				<Textarea
					id="description"
					class="h-64 min-h-16"
					bind:value={settings.description}
					on:blur={handleChange}
				/>
			</div>
			<div class="grid gap-3">
				<Label for="posterImage">
					{m.poster_image()}
				</Label>
				<div class="flex gap-4">
					{#if settings.image && settings.collectionId}
						<img
							src={fileUrl(settings.collectionId, data.event.id, settings.image)}
							class="border-1 h-32 w-32 rounded-md border object-cover md:h-72 md:w-72"
							alt=""
						/>
					{:else}
						<div class="h-32 w-32 rounded-md bg-gray-100 md:h-72 md:w-72"></div>
					{/if}
					<div class="flex max-w-72 flex-col gap-2">
						<Input type="file" on:input={handleFileInput} />
						<Button variant="outline" on:click={handleImageRemove}>
							{m.remove_image()}
						</Button>
					</div>
				</div>
			</div>
			<div class="grid gap-3">
				<Label for="moreInfoUrl">
					{m.more_info_url()}
				</Label>
				<Input id="moreInfoUrl" type="url" bind:value={settings.moreInfo} on:blur={handleChange} />
			</div>
		</div>
	</Card.Content>
</Card.Root>

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>
			{m.event_visibility()}
		</Card.Title>
		<Card.Description></Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="grid gap-3">
				<Label for="name">
					{m.start_date()}
				</Label>
				<DatePicker
					value={settings.startDate ? fromDate(settings.startDate, 'Asia/Singapore') : undefined}
					onValueChange={(v) => {
						settings.startDate = v?.toDate('Asia/Singapore') || null;
						handleChange();
					}}
				/>
			</div>
			<div class="grid gap-3">
				<Label for="name">
					{m.end_date()}
				</Label>
				<DatePicker
					value={settings.endDate ? fromDate(settings.endDate, 'Asia/Singapore') : undefined}
					onValueChange={(v) => {
						settings.endDate = v?.toDate('Asia/Singapore') || null;
						handleChange();
					}}
				/>
			</div>
			<div class="flex items-center space-x-2">
				<Checkbox
					checked={settings.beforeStartDate === 'allow'}
					onCheckedChange={(checked) => {
						settings.beforeStartDate = checked ? 'allow' : 'disallow';
						handleChange();
					}}
				/>
				<Label
					class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
				>
					{m.allow_early_applications()}
				</Label>
			</div>
			<div class="flex items-center space-x-2">
				<Checkbox
					checked={settings.afterStartDate === 'allow'}
					onCheckedChange={(checked) => {
						settings.afterStartDate = checked ? 'allow' : 'disallow';
						handleChange();
					}}
				/>
				<Label
					class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
				>
					{m.allow_applications_after_dateline()}
				</Label>
			</div>
			<div class="flex items-center space-x-2">
				<Checkbox
					checked={settings.canWithdraw === true}
					onCheckedChange={(checked) => {
						settings.canWithdraw = checked === true;
						handleChange();
					}}
				/>
				<Label
					class="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
				>
					Allow applicants to withdraw submitted applications
				</Label>
			</div>
			<EndEarlyButton eventId={data.event.id} onEventEnded={handleEventEnded} />
		</div>
	</Card.Content>
</Card.Root>

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>
			{m.new_event_responses()}
		</Card.Title>
		<Card.Description></Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="grid gap-3">
				<Label for="name">
					{m.response_limit_per_user()}
				</Label>
				<Input
					id="name"
					type="number"
					class="w-72"
					min="1"
					on:input={handleNumberInput}
					value={settings.responseLimit}
					on:blur={handleChange}
				/>
			</div>
			<div class="grid gap-3">
				<Label for="name">
					{m.response_serial_id_prefix()} （ex: 1132LE）
				</Label>
				<Input
					id="name"
					type="text"
					class="w-72"
					bind:value={settings.responsePrefix}
					on:blur={handleChange}
				/>
			</div>
			<div class="grid gap-3">
				<Label for="reprQuestion">
					{m.question_answer_to_represent_application()}
				</Label>
				<Select.Root
					selected={Array.isArray(data.questions)
						? data.questions
								.filter((q) => q.type === 'shortText')
								.find((q) => q.id === settings.reprQuestion)
							? {
									label:
										(
											data.questions
												.filter((q) => q.type === 'shortText')
												.find((q) => q.id === settings.reprQuestion)?.title || m.untitled_question()
										)
											.replace(/<[^>]*>/g, '')
											.replace(/&[^;]+;/g, '') || m.untitled_question(),
									value: settings.reprQuestion
								}
							: undefined
						: undefined}
					onSelectedChange={(v) => {
						settings.reprQuestion = v?.value || '';
						handleChange();
					}}
				>
					<Select.Trigger class="w-72">
						<Select.Value placeholder={m.select_a_question_placeholder()} />
					</Select.Trigger>
					<Select.Content>
						<Select.Item value="">
							{m.none_selected()}
						</Select.Item>
						{#if Array.isArray(data.questions) && data.questions.filter((q) => q.type === 'shortText').length > 0}
							{#each data.questions.filter((q) => q.type === 'shortText') as question}
								<Select.Item value={question.id}>
									<div class="truncate whitespace-nowrap">
										{(question.title || m.untitled_question())
											.replace(/<[^>]*>/g, '')
											.replace(/&[^;]+;/g, '')}
									</div>
								</Select.Item>
							{/each}
						{:else}
							<Select.Item value="" disabled>{m.no_questions_available()}</Select.Item>
						{/if}
					</Select.Content>
				</Select.Root>
			</div>
		</div>
	</Card.Content>
</Card.Root>

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>{m.guest_applications()}</Card.Title>
		<Card.Description>{m.guest_applications_help()}</Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="flex items-center space-x-2">
				<Checkbox
					id="allowGuests"
					checked={settings.allowGuests === true}
					onCheckedChange={(checked) => {
						settings.allowGuests = checked === true;
						handleChange();
					}}
				/>
				<Label for="allowGuests" class="text-sm font-medium leading-none">
					{m.allow_guest_applications()}
				</Label>
			</div>
			{#if settings.allowGuests}
				<div class="grid gap-3">
					<Label for="guestTitle">{m.guest_entry_title()}</Label>
					<Input
						id="guestTitle"
						type="text"
						placeholder={m.guest_entry_title_default()}
						bind:value={settings.guestTitle}
						on:blur={handleChange}
					/>
				</div>
				<div class="grid gap-3">
					<Label for="guestDescription">{m.guest_entry_description()}</Label>
					<Textarea
						id="guestDescription"
						placeholder={m.guest_entry_description_default()}
						bind:value={settings.guestDescription}
						on:blur={handleChange}
					/>
				</div>
			{/if}
		</div>
	</Card.Content>
</Card.Root>

<Card.Root class="max-w-3xl border-destructive">
	<Card.Header>
		<Card.Title>
			{m.danger_zone()}
		</Card.Title>
		<Card.Description></Card.Description>
	</Card.Header>
	<Card.Content>
		<div class="grid gap-6">
			<div class="grid gap-3">
				<Label for="name">
					{m.change_event_status()}
				</Label>
				<Select.Root
					selected={[
						{ label: m.active(), value: 'active' },
						{ label: m.archived(), value: 'archived' }
					].find((v) => v.value === settings.status) || { label: m.active(), value: 'active' }}
					onSelectedChange={(v) => {
						settings.status = v?.value || 'active';
						handleChange();
					}}
				>
					<Select.Trigger class="w-72">
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						<Select.Item value="active">
							{m.active()}
						</Select.Item>
						<Select.Item value="archived">
							{m.archived()}
						</Select.Item>
					</Select.Content>
				</Select.Root>
			</div>
			<div class="grid gap-3">
				<Label for="name">
					{m.delete_this_event_forever()}
				</Label>

				<Dialog.Root>
					<Dialog.Trigger>
						{#snippet child({ props })}
						<Button {...props} class="w-72" variant="destructive">
							{m.delete_event()}
						</Button>
						{/snippet}
					</Dialog.Trigger>
					<Dialog.Content>
						<Dialog.Header>
							<Dialog.Title>
								{m.delete_event_title()}
							</Dialog.Title>
							<Dialog.Description>
								{m.delete_event_desc()}
							</Dialog.Description>
						</Dialog.Header>
						<div class="py-4">
							<p class="mb-2 text-sm text-destructive">
								{m.this_action_cannot_be_undone()}
							</p>
							<p class="mb-4 text-sm">
								{m.type_confirm_delete_to_confirm()}
							</p>
							<Input type="text" placeholder="CONFIRM DELETE" bind:value={deleteConfirmation} />
						</div>
						<Dialog.Footer>
							<Dialog.Close>
								<Button variant="outline">{m.cancel()}</Button>
							</Dialog.Close>
							<Button
								on:click={handleDeleteEvent}
								variant="destructive"
								disabled={deleteConfirmation !== 'CONFIRM DELETE'}
							>
								{m.delete_event()}
							</Button>
						</Dialog.Footer>
					</Dialog.Content>
				</Dialog.Root>
			</div>
		</div>
	</Card.Content>
</Card.Root>
