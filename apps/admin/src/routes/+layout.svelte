<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation';
	import { getLocale, localizeUrl } from '$lib/paraglide/runtime.js';
	import { Tooltip } from 'bits-ui';
	import { Toaster } from '$lib/components/ui/sonner';
	import '@fontsource/geist-mono';
	import '@fontsource/geist-sans/400.css';
	import '../app.css';

	beforeNavigate(({ to, willUnload, cancel }) => {
		if (willUnload || !to?.route.id || to.url.origin !== location.origin) return;
		const localized = localizeUrl(to.url.href, { locale: getLocale() });
		if (localized.pathname === to.url.pathname) return;
		cancel();
		void goto(localized);
	});
</script>

<Toaster />
<Tooltip.Provider>
	<slot />
</Tooltip.Provider>
