<script lang="ts">
	import { goto } from '$app/navigation';
	import { createPageStore } from '$lib/page-store';
	const page = createPageStore();
	import { PUBLIC_BASE_PATH } from '$app/env/public';
	import { breadcrumbs } from '$lib/breadcrumbs.js';
	import { Badge } from '$lib/components/ui/badge';
	import * as Breadcrumb from '$lib/components/ui/breadcrumb';
	import { Button } from '$lib/components/ui/button';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import * as Popover from '$lib/components/ui/popover';
	import * as Sheet from '$lib/components/ui/sheet';
	import * as m from '$lib/paraglide/messages.js';
	import { locales, getLocale, localizeHref } from '$lib/paraglide/runtime.js';
	import { api } from '$lib/data/client';
	import {
		ALargeSmall,
		CalendarFold,
		CircleUser,
		Languages,
		LogOutIcon,
		Menu,
		Settings2Icon
	} from '@lucide/svelte';
	import { onMount } from 'svelte';

	export let data;
	$: user = data.admin;
	let currentFontSize: number = 1;

	const nav = [
		{
			icon: CalendarFold,
			text: m.events(),
			href: `${PUBLIC_BASE_PATH}/events`,
			badge: 0,
			path: 'events'
		},
		{
			icon: CircleUser,
			text: m.users(),
			href: `${PUBLIC_BASE_PATH}/users`,
			badge: 0,
			path: 'users'
		},
		{
			icon: Settings2Icon,
			text: m.settings(),
			href: `${PUBLIC_BASE_PATH}/settings`,
			badge: 0,
			path: 'settings'
		}
	];

	function setFontSize(multiplier: number) {
		currentFontSize = multiplier;
		document.documentElement.style.setProperty('--font-multiplier', multiplier.toString());
		localStorage.setItem('font-multiplier', multiplier.toString());
	}

	function handleLogout() {
		void api.command('logout', {}).then(() => goto(PUBLIC_BASE_PATH + '/auth', { refreshAll: true }));
		document.cookie = 'pb_auth=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
	}

	onMount(() => {
		const savedFontSize = localStorage.getItem('font-multiplier') || '1';
		currentFontSize = parseFloat(savedFontSize);
		document.documentElement.style.setProperty('--font-multiplier', savedFontSize);
	});
</script>

<div class="grid min-h-screen w-full md:grid-cols-[220px_1fr] lg:grid-cols-[280px_1fr]">
	<div class="hidden border-r bg-muted/40 md:block">
		<div class="flex h-full max-h-screen flex-col gap-2">
			<div class="flex h-14 items-center border-b px-4 lg:h-[60px] lg:px-6">
				<a href="{PUBLIC_BASE_PATH}/events" class="flex items-center gap-2 font-semibold">
					<span>{m.admin()}</span>
				</a>
			</div>
			<div class="flex-1">
				<nav class="grid items-start px-2 text-sm font-medium lg:px-4">
					{#each nav as { icon, text, href, badge }}
						<a
							{href}
							class="flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-all hover:text-primary"
						>
							<svelte:component this={icon} class="h-4 w-4" />
							<span>{text}</span>
							{#if badge}
								<Badge
									class="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
								>
									{badge}
								</Badge>
							{/if}
						</a>
					{/each}
				</nav>
			</div>
		</div>
	</div>

	<div class="flex min-w-0 flex-col">
		<header class="flex min-w-0 items-center border-b bg-muted/40 px-4 h-14 lg:h-[60px] lg:px-6">
			<Sheet.Root>
				<Sheet.Trigger>
					{#snippet child({ props })}
					<Button variant="outline" size="icon" class="shrink-0 md:hidden" {...props}>
						<Menu class="h-5 w-5" />
						<span class="sr-only">Open navigation</span>
					</Button>
					{/snippet}
				</Sheet.Trigger>
				<Sheet.Content side="left" class="flex flex-col">
					<nav class="grid gap-2 text-lg font-medium">
						<a
							href="{PUBLIC_BASE_PATH}/events"
							class="flex items-center gap-2 text-lg font-semibold"
						>
							<span>{m.admin()}</span>
						</a>
						{#each nav as { icon, text, href, badge }}
							<a
								{href}
								class="mx-[-0.65rem] flex items-center gap-4 rounded-xl px-3 py-2 text-muted-foreground hover:text-foreground"
							>
								<svelte:component this={icon} class="h-4 w-4" />
								<span>{text}</span>
								{#if badge}
									<Badge
										class="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
									>
										{badge}
									</Badge>
								{/if}
							</a>
						{/each}
					</nav>
				</Sheet.Content>
			</Sheet.Root>

			<div class="hidden min-w-0 flex-1 sm:block">
				{#if $breadcrumbs.length > 0}
					<Breadcrumb.Root>
						<Breadcrumb.List>
							{#each $breadcrumbs as { text, href }, i}
								<Breadcrumb.Item>
									<Breadcrumb.Link {href} class="max-w-[200px] truncate" title={text}
										>{text}</Breadcrumb.Link
									>
								</Breadcrumb.Item>
								{#if i !== $breadcrumbs.length - 1}
									<Breadcrumb.Separator />
								{/if}
							{/each}
						</Breadcrumb.List>
					</Breadcrumb.Root>
				{/if}
			</div>

			{#if user}
				<span class="ml-4 hidden max-w-64 truncate xl:block">{user.email}</span>
			{/if}

			<Popover.Root>
				<Popover.Trigger>
					{#snippet child({ props })}
					<Button size="icon" variant="ghost" {...props} class="ml-auto">
						<ALargeSmall size={16} />
						<span class="sr-only">Text size</span>
					</Button>
					{/snippet}
				</Popover.Trigger>
				<Popover.Content class="flex w-max gap-1 p-2">
					{#each [{ size: 1, label: 'M' }, { size: 1.25, label: 'L' }, { size: 1.5, label: 'XL' }] as { size, label }}
						<Button
							size="icon"
							variant={currentFontSize === size ? 'default' : 'outline'}
							on:click={() => setFontSize(size)}
							class="h-8 w-8 text-xs"
						>
							{label}
						</Button>
					{/each}
				</Popover.Content>
			</Popover.Root>

			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
					<Button size="icon" variant="ghost" {...props}>
						<Languages size={16} />
						<span class="sr-only">Language</span>
					</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content>
					<DropdownMenu.Group>
						{#each locales as lang}
							<DropdownMenu.Item
								href={localizeHref($page.url.pathname, { locale: lang })}
								hreflang={lang}
								data-sveltekit-reload
								disabled={lang === getLocale()}
							>
								{#if lang === getLocale()}
									<span class="font-bold">{lang}</span>
								{:else}
									{lang}
								{/if}
							</DropdownMenu.Item>
						{/each}
					</DropdownMenu.Group>
				</DropdownMenu.Content>
			</DropdownMenu.Root>

			<Button size="icon" variant="ghost" on:click={handleLogout}>
				<LogOutIcon size={16} />
				<span class="sr-only">Sign out</span>
			</Button>
		</header>

		<div
			class="min-w-0 max-h-[calc(100vh-3.5rem)] flex-1 overflow-x-hidden overflow-y-auto lg:max-h-[calc(100vh-60px)]"
		>
			<div class="flex min-w-0 flex-col gap-4 p-4 lg:max-h-[calc(100vh-60px)] lg:gap-6 lg:p-6">
				<slot />
				<div class="min-h-16" />
			</div>
		</div>
	</div>
</div>
