<script lang="ts">
	import { m } from '$lib/paraglide/messages.js';
</script>

<div class="flex items-center gap-4">
  <h1 class="text-lg font-semibold md:text-2xl">
    {m.review_completed_title()}
  </h1>
</div>

<span class="text-muted-foreground">
  <p>{m.review_completed_description()}</p>
  <p>{m.review_completed_thanks()}</p>
</span>
