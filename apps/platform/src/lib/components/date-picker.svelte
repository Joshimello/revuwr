<script lang="ts">
  import CalendarIcon from "@lucide/svelte/icons/calendar";
  import {
    type DateValue,
    DateFormatter,
    getLocalTimeZone,
  } from "@internationalized/date";
  import { cn } from "$lib/utils.js";
  import { Button } from "$lib/components/ui/button";
  import { Calendar } from "$lib/components/ui/calendar";
  import * as Popover from "$lib/components/ui/popover";
 
  const df = new DateFormatter("en-US", {
    dateStyle: "long",
  });
 
  export let value: DateValue | undefined = undefined;
  export let minValue: DateValue | undefined = undefined;
  export let maxValue: DateValue | undefined = undefined;

  type OnChangeFn<T> = (value: T) => void;
  export let onValueChange: OnChangeFn<DateValue | undefined>;
</script>
 
<Popover.Root>
  <Popover.Trigger>
    {#snippet child({ props })}
    <Button
      variant="outline"
      class={cn(
        "w-full justify-start text-left font-normal",
        !value && "text-muted-foreground"
      )}
      {...props}
    >
      <CalendarIcon class="mr-2 h-4 w-4" />
      {value ? df.format(value.toDate(getLocalTimeZone())) : "Select a date"}
    </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-auto p-0">
    <Calendar
      type="single"
      bind:value
      {minValue}
      {maxValue}
      placeholder={minValue}
      initialFocus
      onValueChange={onValueChange}
    />
  </Popover.Content>
</Popover.Root>
