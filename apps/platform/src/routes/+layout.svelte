<script lang="ts">
	import { Tooltip } from 'bits-ui';
	import { Toaster } from '$lib/components/ui/sonner';
	import '@fontsource/geist-sans';
	import '@github/relative-time-element';
	import '../app.css';
</script>

<Toaster />

<Tooltip.Provider>
	<slot />
</Tooltip.Provider>
