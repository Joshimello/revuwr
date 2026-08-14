<script lang="ts">
	import { Input } from '$lib/components/ui/input';
	import * as Table from '$lib/components/ui/table';
	import { Textarea } from '$lib/components/ui/textarea';
	import type { QuestionsResponse } from '$lib/pocketbase/pocketbase-types';
	import { calculateBudgetValues } from '$lib/response-repr';
	import { onMount } from 'svelte';

	export let question: QuestionsResponse;
	const schema = question.options as {
		name: string;
		defaultPrice: number;
		isConstantPrice: boolean;
		isLimitPrice: boolean;
		maxPrice: number;
		minPrice: number;
		defaultQuantity: number;
		isConstantQuantity: boolean;
		isLimitQuantity: boolean;
		maxQuantity: number;
		minQuantity: number;
		calculationMethod: string;
		roundingMethod: 'none' | 'round' | 'floor' | 'ceil';
		roundingDecimalPlaces: number;
		customFormula: string;
		rangeTable: {
			input: number[];
			output: number[];
		};
		conditionTable: {
			condition: string;
			value: number;
		}[];
		isLimitTotal: boolean;
		maxTotal: number;
		minTotal: number;
		description: string;
		requestExplaination: boolean;
		explaination: string;
		comment: string;
		minFinalTotal: number;
		maxFinalTotal: number;
	}[];

	export let value: typeof schema = [];

	onMount(() => {
		if (value.length === 0) {
			value = schema.map((item) => ({ ...item }));
		}
	});

	$: calculation = calculateBudgetValues(value);
</script>

<div class="flex w-full flex-col">
	<div class="w-full rounded-md border">
		<Table.Root>
			<Table.Header>
				<Table.Row>
					<Table.Head class="w-min"></Table.Head>
					<Table.Head>經費項目</Table.Head>
					<Table.Head>單價（元）</Table.Head>
					<Table.Head>數量</Table.Head>
					<Table.Head>總價（元）</Table.Head>
					<Table.Head>修改說明</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each value as item, index}
					<Table.Row>
						<Table.Cell>{index + 1}.</Table.Cell>
						<Table.Cell>{item.name}</Table.Cell>

						<Table.Cell>
							{#if item.isConstantPrice}
								<Input type="number" value={item.defaultPrice} disabled />
							{:else}
								<!-- two‐way bind straight to value[index].defaultPrice -->
								<Input
									type="number"
									bind:value={item.defaultPrice}
									min={item.isLimitPrice ? item.minPrice : undefined}
									max={item.isLimitPrice ? item.maxPrice : undefined}
								/>
								{#if item.isLimitPrice}
									<small
										class={item.defaultPrice < item.minPrice || item.defaultPrice > item.maxPrice
											? 'text-destructive'
											: 'text-muted-foreground'}
									>
										{item.minPrice} → {item.maxPrice}
									</small>
								{/if}
							{/if}
						</Table.Cell>

						<Table.Cell>
							{#if item.isConstantQuantity}
								<Input type="number" value={item.defaultQuantity} disabled />
							{:else}
								<Input
									type="number"
									bind:value={item.defaultQuantity}
									min={item.isLimitQuantity ? item.minQuantity : undefined}
									max={item.isLimitQuantity ? item.maxQuantity : undefined}
								/>
								{#if item.isLimitQuantity}
									<small
										class={item.defaultQuantity < item.minQuantity ||
										item.defaultQuantity > item.maxQuantity
											? 'text-destructive'
											: 'text-muted-foreground'}
									>
										{item.minQuantity} → {item.maxQuantity}
									</small>
								{/if}
							{/if}
						</Table.Cell>
						<Table.Cell class="w-48 align-top">
							{calculation.items[index] ?? 'ERROR'}
						</Table.Cell>
						<Table.Cell class="w-96 align-top">
							<Textarea class="mt-2" placeholder="" bind:value={item.explaination} disabled />
							<Textarea class="mt-2" placeholder="修改說明" bind:value={item.comment} />
						</Table.Cell>
					</Table.Row>
				{/each}
				<Table.Row>
					<Table.Cell></Table.Cell>
					<Table.Cell>總價</Table.Cell>
					<Table.Cell></Table.Cell>
					<Table.Cell></Table.Cell>
					<Table.Cell>
						{calculation.total}
					</Table.Cell>
					<Table.Cell>
						{#if calculation.total === 'ERROR'}
							<span class="text-destructive">計算錯誤</span>
						{:else if value.length > 0 &&
						(calculation.total < value[0].minFinalTotal ||
							calculation.total > value[0].maxFinalTotal)}
							<span class="text-destructive"
								>總價超出範圍
								{value[0].minFinalTotal} -> {value[0].maxFinalTotal}
							</span>
						{/if}
					</Table.Cell>
				</Table.Row>
			</Table.Body>
		</Table.Root>
	</div>
</div>
