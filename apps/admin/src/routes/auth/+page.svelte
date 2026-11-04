<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';

	export let form;
</script>

<svelte:head>
	<title>Admin Login</title>
</svelte:head>

<div
	class="flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100 px-4"
>
	<div class="w-full max-w-md">
		<div class="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
			<form method="POST" class="space-y-6">
				{#if form?.error}
					<p role="alert" class="text-sm text-red-600">{form.error}</p>
				{/if}
				<div class="space-y-2">
					<Label for="email" class="text-sm font-medium text-gray-700">Email</Label>
					<Input
						id="email"
						type="email"
						name="email"
						value={form?.email || ''}
						placeholder="admin@example.com"
						required
						class="h-12 border-gray-200 text-base focus:border-gray-400 focus:ring-0"
					/>
				</div>

				<div class="space-y-2">
					<Label for="password" class="text-sm font-medium text-gray-700">Password</Label>
					<Input
						id="password"
						type="password"
						name="password"
						required
						class="h-12 border-gray-200 text-base focus:border-gray-400 focus:ring-0"
					/>
				</div>

				<Button
					type="submit"
					class="h-12 w-full bg-gray-900 text-base font-medium hover:bg-gray-800 focus:ring-gray-900"
				>
					Sign in
				</Button>
			</form>
		</div>
	</div>
</div>
