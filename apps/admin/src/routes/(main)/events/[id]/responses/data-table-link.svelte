<script lang="ts">
  import { fileUrl } from "$lib/data/client";
  export let collectionId: string
  export let recordId: string
  export let file: string[]
</script>

{#if file.length > 0}
  {#each file as f}
    <a href={fileUrl(collectionId, recordId, f)} target="_blank" rel="noopener noreferrer" class="text-blue-500 underline">
      {f}
    </a>
  {/each}
{:else}
  -
{/if}