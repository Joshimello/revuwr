<script lang="ts">
	import { applyAction, deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import * as Alert from '$lib/components/ui/alert';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import { m } from '$lib/paraglide/messages.js';
	import { Info } from '@lucide/svelte';
	import { onDestroy } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { isAnswerEffectivelyValid, validateAnswer } from './answer-validation';
	import { getNextQuestionIndex } from './navigation';
	import questionTypes from './question-types';
	import { answers, application, currentIndex, event, isReadOnly } from './stores';
	import { isDraftSaveType, isTableQuestionType } from './draft-save';
	import { canSubmitApplication } from './submission-state';
	import type { ExpandedResponse } from './types';

	export let content: ExpandedResponse;
	const question = content.expand?.question;

	let value: unknown = content.response;

	let isLoading = false;
	let isUpdating = false;

	// Check if all other questions are valid (including conditional logic).
	// The current answer uses live field validation and is persisted immediately before submission.
	$: allOtherAnswersValid = $answers.every((answer, index) => {
		if (index === $currentIndex) return true;

		return isAnswerEffectivelyValid(answer, $answers);
	});

	$: validationResult = validateAnswer(question, value);

	// Computed validation for current answer
	$: isCurrentAnswerValid = validationResult.valid;

	$: canSubmit = canSubmitApplication({
		applicationStatus: $application?.status,
		eventStatus: $event?.status,
		currentIndex: $currentIndex,
		answerCount: $answers.length,
		currentAnswerValid: isCurrentAnswerValid,
		allOtherAnswersValid,
		isReadOnly: $isReadOnly,
		isLoading,
		isUpdating
	});

	// Track current question ID to detect navigation
	let currentQuestionId = content.id;

	// Reset value only when navigating to a different question
	$: if (content.id !== currentQuestionId) {
		currentQuestionId = content.id;
		value = content.response;
		lastSavedDraft = JSON.stringify(content.response ?? null);
	}

	// Row-based answers (members, activities) are saved as drafts on every change, even while
	// incomplete, so applicants don't lose rows they've entered when they leave the page.
	let lastSavedDraft = JSON.stringify(content.response ?? null);
	let pendingDraft: string | null = null;
	let draftTimer: ReturnType<typeof setTimeout> | undefined;

	$: scheduleDraftSave(value, $isReadOnly);

	function scheduleDraftSave(current: unknown, readOnly: boolean) {
		if (readOnly || !isDraftSaveType(question?.type)) return;
		const serialized = JSON.stringify(current ?? null);
		if (serialized === lastSavedDraft) return;
		pendingDraft = serialized;
		clearTimeout(draftTimer);
		draftTimer = setTimeout(flushDraft, 500);
	}

	function cancelDraftSave() {
		clearTimeout(draftTimer);
		pendingDraft = null;
	}

	async function flushDraft(keepalive = false) {
		clearTimeout(draftTimer);
		const serialized = pendingDraft;
		if (serialized === null) return;
		pendingDraft = null;

		const formData = new FormData();
		formData.set('answerId', content.id);
		formData.set('answer', serialized);
		formData.set('draft', '1');
		try {
			const response = await fetch('?/updateAnswer', {
				method: 'POST',
				body: formData,
				headers: { 'x-sveltekit-action': 'true' },
				keepalive
			});
			const result = deserialize(await response.text());
			if (result.type !== 'success') throw new Error('Draft save failed');
			lastSavedDraft = serialized;
			// Keep the page store in sync so navigating away and back shows the saved rows.
			const savedResponse = JSON.parse(serialized);
			application.update(
				(current) =>
					current && {
						...current,
						expand: current.expand && {
							...current.expand,
							response: current.expand.response.map((answer) =>
								answer.id === content.id ? { ...answer, response: savedResponse } : answer
							)
						}
					}
			);
		} catch {
			if (!keepalive) toast.error(m.error_save_draft());
		}
	}

	onDestroy(() => {
		if (pendingDraft !== null) void flushDraft(true);
	});

	function handleKeydown(event: KeyboardEvent) {
		if (
			event.key === 'Enter' &&
			!event.shiftKey &&
			!event.ctrlKey &&
			!event.altKey &&
			!event.metaKey
		) {
			// Check if we're not in a textarea or other multiline input
			const target = event.target as HTMLElement;
			if (target.tagName !== 'TEXTAREA' && !target.isContentEditable) {
				event.preventDefault();

				// Check if validation passes
				if (!validationResult.valid) {
					return;
				}

				// If read-only, don't submit
				if (
					$isReadOnly &&
					!($currentIndex === $answers.length - 1 && $application?.status === 'editsRequested')
				) {
					return;
				}

				// Trigger the appropriate button click
				if ($currentIndex < $answers.length - 1) {
					// Continue to next question
					handleContinue();
				} else if (canSubmit) {
					// Submit application only if all questions are valid
					handleSubmit();
				}
			}
		}
	}

	async function handleContinue() {
		cancelDraftSave();
		isUpdating = true;

		// Submit the update form
		const form = document.getElementById('updateAnswerForm') as HTMLFormElement;
		if (form) {
			const formData = new FormData(form);

			try {
				const response = await fetch(form.action, {
					method: 'POST',
					body: formData
				});

				if (response.ok) {
					// Invalidate all data to refresh stores with latest server data
					await invalidateAll();

					$currentIndex = getNextQuestionIndex($answers, $currentIndex, $application?.status);
				} else {
					toast.error(m.error_update_answer());
				}
			} catch (error) {
				toast.error(m.error_update_answer());
			}
		}

		isUpdating = false;
	}

	async function handleSubmit() {
		cancelDraftSave();
		isUpdating = true;

		try {
			// The final question is read-only during an edit request, so only persist it for drafts.
			const updateForm = document.getElementById('updateAnswerForm') as HTMLFormElement;
			if (updateForm && !$isReadOnly) {
				const formData = new FormData(updateForm);
				const response = await fetch(updateForm.action, {
					method: 'POST',
					body: formData
				});

				if (!response.ok) {
					toast.error(m.error_update_answer());
					return;
				}

				await invalidateAll();
			}

			const submitForm = document.getElementById('submitForm') as HTMLFormElement;
			if (!submitForm) return;

			isLoading = true;
			toast.loading(m.toast_submitting_application(), {
				duration: Number.POSITIVE_INFINITY
			});

			const submitResponse = await fetch(submitForm.action, {
				method: 'POST',
				body: new FormData(submitForm),
				headers: {
					'x-sveltekit-action': 'true'
				}
			});
			const result = deserialize(await submitResponse.text());

			if (result.type === 'failure') {
				const resultData = result.data as {
					message?: string;
					invalidAnswers?: { answerId: string }[];
				};
				const firstInvalidAnswerId = resultData.invalidAnswers?.[0]?.answerId;
				const firstInvalidIndex = firstInvalidAnswerId
					? $answers.findIndex((answer) => answer.id === firstInvalidAnswerId)
					: -1;

				if (firstInvalidIndex >= 0) {
					$currentIndex = firstInvalidIndex;
				}
				toast.dismiss();
				toast.error(resultData.message ?? m.error_submit_application());
				isLoading = false;
			} else {
				// The toaster lives in the root layout, so it outlasts the redirect.
				await applyAction(result);
				toast.dismiss();
				if (result.type === 'redirect' || result.type === 'success') {
					toast.success(m.toast_application_submitted());
				} else {
					isLoading = false;
				}
			}
		} catch {
			toast.dismiss();
			toast.error(m.error_submit_application());
			isLoading = false;
		} finally {
			isUpdating = false;
		}
	}
</script>

<svelte:window on:keydown={handleKeydown} />
{#if question && question.type in questionTypes}
	{#key value}
		<div class="flex gap-2">
			{#if question.required}
				<Badge variant="outline">{m.required_badge()}</Badge>
			{:else}
				<Badge variant="secondary">{m.optional_badge()}</Badge>
			{/if}

			{#if !validationResult.valid}
				<span class="text-sm text-destructive">
					{validationResult.message}
				</span>
			{/if}
		</div>
	{/key}

	<div class="flex w-full flex-col gap-2 px-3">
		<span class="text-2xl font-bold">
			<!-- eslint-disable-next-line -->
			{@html question.title}
		</span>
		<span class="text-justify text-sm text-muted-foreground">
			<!-- eslint-disable-next-line -->
			{@html question.description}
		</span>

		<div class:table-question={isTableQuestionType(question.type)}>
			<svelte:component
				this={questionTypes[question.type].component}
				{question}
				disabled={$isReadOnly}
				bind:value
			/>
		</div>
	</div>

	{#if $answers[$currentIndex].comment}
		<Alert.Root variant="destructive">
			<Alert.Title>{m.alert_comments_title()}</Alert.Title>
			<Alert.Description>
				{$answers[$currentIndex].comment}
			</Alert.Description>
		</Alert.Root>
	{/if}

	{#if !$isReadOnly || ($currentIndex === $answers.length - 1 && $application?.status === 'editsRequested')}
		{#key value}
			<div class="mt-6 mb-20 flex items-center gap-2">
				{#if $currentIndex < $answers.length - 1}
					<Button
						on:click={handleContinue}
						disabled={!isCurrentAnswerValid || $isReadOnly || isUpdating}
						class="flex-1 md:flex-none"
					>
						{isUpdating ? m.button_saving() : m.button_continue()}
					</Button>
				{:else}
					<Button on:click={handleSubmit} disabled={!canSubmit} class="flex-1 md:flex-none">
						{isUpdating
							? m.button_saving()
							: isLoading
								? m.button_submitting()
								: m.button_submit_application()}
					</Button>
				{/if}

				<Tooltip.Root delayDuration={0}>
					<Tooltip.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="outline" size="icon" class="h-7 w-7">
								<Info size={14} />
							</Button>
						{/snippet}
					</Tooltip.Trigger>
					<Tooltip.Content>{m.tooltip_question_saved()}</Tooltip.Content>
				</Tooltip.Root>
			</div>
		{/key}
	{/if}

	<!-- Hidden form for updating answers -->
	<form id="updateAnswerForm" method="post" action="?/updateAnswer" style="display: none;">
		<input type="hidden" name="answerId" value={content.id} />
		<input type="hidden" name="answer" value={JSON.stringify(value)} />
	</form>

	<!-- Hidden form for submitting application -->
	<form id="submitForm" method="post" action="?/submit" style="display: none;"></form>
{:else}
	{m.invalid_question()}
{/if}

<style>
	/* Table questions get more room than the normal reading column on wide screens. */
	@media (min-width: 768px) {
		.table-question {
			/* Centered with margins, not transform, so fixed-position popovers still work. */
			--table-width: min(80rem, calc(100vw - 3rem));
			width: var(--table-width);
			margin-left: calc((100% - var(--table-width)) / 2);
		}
	}
</style>
