<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Command from '$lib/components/ui/command/index.js';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';
	import * as m from '$lib/paraglide/messages.js';
	import { cn } from '$lib/utils.js';
	import CaretSort from '@lucide/svelte/icons/chevrons-up-down';
	import Check from '@lucide/svelte/icons/check';
	import { countries, getCountryFlag } from '@repo/form-schema/countries';

	let open = false;
	export let value: string = '';
	export let lang: 'en' | 'zh' = 'zh';
	export let onCountryChange: ((value: string) => void) | undefined = undefined;
	export let showFlag: boolean = true;

	$: formattedCountries = countries
		.map((country) => ({
			code: country.code,
			name: country[lang],
			flag: getCountryFlag(country.code)
		}))
		.sort(
			(a, b) =>
				// Most applicants pick Taiwan, so it comes first.
				Number(b.code === 'TW') - Number(a.code === 'TW') ||
				a.name.localeCompare(b.name, lang === 'en' ? 'en' : 'zh-Hant-TW')
		);

	$: selectedCountry = formattedCountries.find((country) => country.code === value);
	$: selectedValue = selectedCountry
		? showFlag
			? `${selectedCountry.flag} ${selectedCountry.name}`
			: selectedCountry.name
		: m.country_picker_select_placeholder();

	function closePicker() {
		open = false;
		if (onCountryChange) {
			onCountryChange(value);
		}
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
		<Button
			{...props}
			variant="outline"
			role="combobox"
			aria-expanded={open}
			class="flex w-full justify-between overflow-hidden"
		>
			{selectedValue}
			<CaretSort class="ml-2 h-4 w-4 shrink-0 opacity-50" />
		</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content class="w-[300px] p-0">
		<Command.Root>
			<Command.Input placeholder={m.country_picker_search_placeholder()} class="h-9" />
			<Command.Empty>{m.country_picker_no_countries_found()}</Command.Empty>
			<Command.Group>
				<ScrollArea class="h-72">
					{#each formattedCountries as country}
						<Command.Item
							value={country.name}
							keywords={[country.code]}
							onSelect={() => {
								value = country.code;
								closePicker();
							}}
						>
							<Check
								class={cn('mr-2 h-4 w-4 shrink-0', value !== country.code && 'text-transparent')}
							/>
							{#if showFlag}
								<span class="mr-2">{country.flag}</span>
							{/if}
							<span class="min-w-0 flex-1">{country.name}</span>
							<Badge
								variant="outline"
								class="mr-2 w-10 shrink-0 justify-center px-0 text-muted-foreground"
							>
								{country.code}
							</Badge>
						</Command.Item>
					{/each}
				</ScrollArea>
			</Command.Group>
		</Command.Root>
	</Popover.Content>
</Popover.Root>
