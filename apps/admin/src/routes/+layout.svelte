<script lang="ts">
	import { Tooltip } from 'bits-ui';
	import { Toaster } from '$lib/components/ui/sonner';
	import '@fontsource/geist-mono';
	import '@fontsource/geist-sans/400.css';
	import '../app.css';
</script>

<Toaster />
<Tooltip.Provider>
	<slot />
</Tooltip.Provider>
