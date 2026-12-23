<script lang="ts">
	import { enhance } from '$app/forms';
	import { base } from '$lib/base-path';
	import * as Alert from '$lib/components/ui/alert';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { m } from '$lib/paraglide/messages.js';
	import { getAndClearRedirectUrl } from '$lib/utils/redirect';
	import { ChevronLeft, CircleAlertIcon, MailCheck } from '@lucide/svelte';
	import type { SubmitFunction } from './$types';

	export let data;
	export let form;

	const fields = [
		{ id: 'name', label: m.guest_name(), type: 'text', autocomplete: 'name', max: 100 },
		{ id: 'email', label: m.guest_email(), type: 'email', autocomplete: 'email', max: 254 },
		{ id: 'phone', label: m.guest_phone(), type: 'tel', autocomplete: 'tel', max: 30 },
		{ id: 'unit', label: m.guest_unit(), type: 'text', autocomplete: 'off', max: 150 },
		{ id: 'course', label: m.guest_course(), type: 'text', autocomplete: 'off', max: 200 }
	] as const;

	// An expired link was sent to someone who already gave their details, so only ask for the email.
	const linkExpired = data.expired || (!!form && 'expired' in form);
	let returning = data.returning || linkExpired || !data.canRequest;
	let submitting = false;
	let editing = false;

	$: sent = form && 'sent' in form && !editing ? form : null;
	$: message = (form && 'message' in form && form.message) || '';
	$: invalid = ((form && 'invalid' in form && form.invalid) || []) as string[];

	// Keep what was typed: a mistyped email should not mean filling in everything again.
	const submit: SubmitFunction = () => {
		submitting = true;
		return async ({ update }) => {
			editing = false;
			await update({ reset: false });
			submitting = false;
		};
	};
</script>

<svelte:head>
	<title>{data.event.name}</title>
</svelte:head>

<div class="mb-6 flex items-center gap-4">
	<Button variant="outline" size="icon" class="h-7 w-7" href={base + '/create/' + data.event.id}>
		<ChevronLeft class="h-4 w-4" />
		<span class="sr-only">{m.button_back()}</span>
	</Button>
</div>

<Card.Root class="mx-auto max-w-xl">
	<Card.Header>
		<Card.Description>{data.event.name}</Card.Description>
		<Card.Title class="mt-1">
			{#if data.token}
				{m.guest_enter_title()}
			{:else if sent}
				{m.guest_sent_title()}
			{:else if returning}
				{m.guest_resend_title()}
			{:else}
				{m.guest_form_title()}
			{/if}
		</Card.Title>
	</Card.Header>
	<Card.Content class="flex flex-col gap-5">
		{#if message || data.expired}
			<Alert.Root variant="destructive">
				<CircleAlertIcon class="size-4" />
				<Alert.Description>{message || m.guest_link_expired()}</Alert.Description>
			</Alert.Root>
		{/if}

		{#if data.token}
			<p class="text-sm text-muted-foreground">{m.guest_enter_description()}</p>
			<!-- A leftover school sign-in redirect would send the guest away from their draft. -->
			<form method="post" action="?/enter" on:submit={() => getAndClearRedirectUrl()}>
				<input type="hidden" name="token" value={data.token} />
				<Button type="submit" size="lg" class="w-full">{m.guest_enter_button()}</Button>
			</form>
		{:else}
			{#if sent}
				<div class="flex gap-3 text-sm" role="status">
					<MailCheck class="mt-0.5 size-5 shrink-0" />
					<div class="flex flex-col gap-1">
						<p>
							{'resent' in sent && sent.resent
								? m.guest_resent_description({ email: sent.sent ?? '' })
								: m.guest_sent_description({ email: sent.sent ?? '' })}
						</p>
						<p class="text-muted-foreground">{m.guest_sent_hint()}</p>
						{#if 'devLink' in sent && sent.devLink}
							<a class="break-all underline" href={sent.devLink}>Local development link</a>
						{/if}
					</div>
				</div>
			{/if}

			{#if returning}
				<form method="post" action="?/resend" use:enhance={submit} class="flex flex-col gap-4">
					{#if !sent}
						<p class="text-sm text-muted-foreground">{m.guest_resend_description()}</p>
					{/if}
					<div class="grid gap-2" class:hidden={!!sent}>
						<Label for="email">{m.guest_email()}</Label>
						<Input
							id="email"
							name="email"
							type="email"
							autocomplete="email"
							maxlength={254}
							required
							aria-invalid={invalid.includes('email')}
						/>
					</div>
					<Button type="submit" disabled={submitting} variant={sent ? 'outline' : 'default'}>
						{sent ? m.guest_send_again() : m.guest_send_link()}
					</Button>
				</form>
			{:else}
				<form method="post" action="?/request" use:enhance={submit} class="flex flex-col gap-4">
					{#if !sent}
						<p class="text-sm whitespace-pre-line text-muted-foreground">
							{data.event.description || m.guest_entry_description()}
						</p>
					{/if}
					{#each fields as field}
						<div class="grid gap-2" class:hidden={!!sent}>
							<Label for={field.id}>{field.label} *</Label>
							<Input
								id={field.id}
								name={field.id}
								type={field.type}
								autocomplete={field.autocomplete}
								maxlength={field.max}
								required
								aria-invalid={invalid.includes(field.id)}
							/>
							{#if invalid.includes(field.id)}
								<p class="text-sm text-destructive">{m.guest_field_invalid()}</p>
							{/if}
						</div>
					{/each}
					<Button type="submit" disabled={submitting} variant={sent ? 'outline' : 'default'}>
						{sent ? m.guest_send_again() : m.guest_send_link()}
					</Button>
				</form>
			{/if}

			{#if sent}
				<Button variant="ghost" on:click={() => (editing = true)}>{m.guest_change_email()}</Button>
			{:else if data.canRequest}
				<Button variant="link" on:click={() => (returning = !returning)}>
					{returning ? m.guest_first_time() : m.guest_already_applied()}
				</Button>
			{/if}
		{/if}
	</Card.Content>
</Card.Root>
