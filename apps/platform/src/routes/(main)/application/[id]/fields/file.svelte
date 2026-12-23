<script lang="ts">
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import * as Alert from '$lib/components/ui/alert';
	import { Button } from '$lib/components/ui/button';
	import * as Table from '$lib/components/ui/table';
	import { fileUrl } from '$lib/data/client';
	import { m } from '$lib/paraglide/messages.js';
	import type { QuestionsResponse } from '@repo/db/types';
	import type { Selected } from '$lib/components/ui/select';
	import { FileWarning, SquareArrowOutUpRight, Trash } from '@lucide/svelte';
	import { onMount } from 'svelte';
	import Dropzone from 'svelte-file-dropzone';
	import { toast } from 'svelte-sonner';

	export let question: QuestionsResponse;
	const options = question.options as
		| {
				isMaxFiles: boolean;
				maxFiles: number;
				isSpecificTypes: boolean;
				specificTypes: Selected<string>[];
		  }
		| null
		| Record<string, never>;

	export let disabled = false;
	export let value: {
		collectionId: string;
		recordId: string;
		files: string[];
	}[];

	const fileTypes: Record<string, string[]> = {
		pdf: ['.pdf'],
		image: ['.gif', '.heic', '.heif', '.jpeg', '.jpg', '.png', '.svg', '.webp'],
		audio: ['.aac', '.flac', '.m4a', '.mp3', '.ogg', '.wav'],
		video: ['.avi', '.flv', '.m4v', '.mkv', '.mov', '.mp4', '.mpeg', '.mpg', '.webm', '.wmv'],
		document: ['.doc', '.docx', '.odt', '.pdf', '.rtf', '.txt', '.wpd'],
		spreadsheet: ['.csv', '.ods', '.xls', '.xlsx'],
		presentation: ['.key', '.odp', '.ppt', '.pptx']
	};

	const hasSpecificTypes = (
		opt: typeof options
	): opt is {
		isMaxFiles: boolean;
		maxFiles: number;
		isSpecificTypes: boolean;
		specificTypes: Selected<string>[];
	} => {
		return (
			opt !== null && typeof opt === 'object' && 'isSpecificTypes' in opt && 'specificTypes' in opt
		);
	};

	const checkFileType = (files: string[]) => {
		for (const file of files) {
			const ext = file.split('.').pop();
			if (!ext) return false;
			if (
				hasSpecificTypes(options) &&
				options.isSpecificTypes &&
				options.specificTypes.length > 0
			) {
				if (!options.specificTypes.some((i) => fileTypes[i.value].includes(`.${ext}`))) {
					return false;
				}
			} else {
				return true;
			}
		}
		return true;
	};

	export const checkValid = () => {
		if (value.length == 0 || disabled) {
			return [false, ''];
		}
		if (hasSpecificTypes(options) && options.isMaxFiles && value.length > options.maxFiles) {
			return [false, `Maximum of ${options.maxFiles} files exceeded`];
		}
		if (!checkFileType(value.map((i) => i.files).flat())) {
			return [false, `Invalid file type`];
		}
		return [true, ''];
	};

	onMount(() => {
		if (!value) {
			value = [];
		}
	});

	let acceptedFiles: File[] = [];
	let fileRejections: {
		file: File;
		errors: {
			code: string;
			message: string;
		}[];
	}[] = [];

	const maxFileSizeMB = 25;

	function fileErrorMessage(code: string, message: string): string {
		if (code === 'file-invalid-type') return m.file_error_type();
		if (code === 'file-too-large') return m.file_error_size({ size: maxFileSizeMB });
		if (code === 'too-many-files') return m.file_error_count();
		return message;
	}

	const handleFilesSelect = async (
		e: CustomEvent<{
			acceptedFiles: File[];
			fileRejections: { file: File; errors: { code: string; message: string }[] }[];
		}>
	) => {
		({ acceptedFiles, fileRejections } = e.detail);

		if (acceptedFiles.length === 0) return;

		const formData = new FormData();
		acceptedFiles.forEach((file: File) => {
			formData.append('files', file);
		});

		try {
			const response = await fetch('?/createFiles', {
				method: 'POST',
				body: formData,
				headers: { 'x-sveltekit-action': 'true', accept: 'application/json' }
			});

			if (response.ok) {
				const result = deserialize(await response.text());
				const files = result.type === 'success' ? result.data?.files : undefined;
				if (Array.isArray(files)) {
					const filePaths = files.map(
						(i: { collectionId: string; id: string; file: string[] }) => ({
							collectionId: i.collectionId,
							recordId: i.id,
							files: i.file
						})
					);
					value = [...value, ...filePaths];

					// Invalidate all data to refresh stores with latest server data
					await invalidateAll();
				} else {
					toast.error(m.error_upload_files());
				}
			} else {
				toast.error(m.error_upload_files());
			}
		} catch (error) {
			toast.error(m.error_upload_files());
		}
	};
</script>

{#if value}
	{#if value.length > 0}
		<Table.Root class="border">
			<Table.Header>
				<Table.Row>
					<Table.Head></Table.Head>
					<Table.Head>{m.file_name()}</Table.Head>
					<Table.Head class="text-nowrap">{m.file_type()}</Table.Head>
					<Table.Head class="text-right">{m.file_link()}</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each value as { collectionId, recordId, files }}
					{#each files as file}
						<Table.Row>
							<Table.Cell>
								<form
									method="post"
									action="?/removeFile"
									use:enhance={({ formData }) => {
										formData.set('fileId', recordId);
										formData.set('fileName', file);

										return async ({ result }) => {
											if (result.type === 'success') {
												value = value.filter((i) => {
													const j = i.files.filter((k) => k != file);
													if (j.length == 0) return false;
													i.files = j;
													return true;
												});

												// Invalidate all data to refresh stores with latest server data
												await invalidateAll();
											} else {
												toast.error(m.error_delete_file());
											}
										};
									}}
								>
									<Button {disabled} size="icon" variant="secondary" class="h-8 w-8" type="submit">
										<Trash size={16} />
									</Button>
								</form>
							</Table.Cell>
							<Table.Cell>{file}</Table.Cell>
							<Table.Cell>
								{@const ext = file.split('.').pop() || m.unknown()}
								{ext}
							</Table.Cell>
							<Table.Cell class="text-right">
								<Button
									size="icon"
									variant="secondary"
									class="h-8 w-8"
									href={fileUrl(collectionId, recordId, file)}
									target="_blank"
									rel="noopener noreferrer"
								>
									<SquareArrowOutUpRight size={16} />
								</Button>
							</Table.Cell>
						</Table.Row>
					{/each}
				{/each}
			</Table.Body>
		</Table.Root>
	{/if}

	<Dropzone
		{disabled}
		on:drop={handleFilesSelect}
		multiple={hasSpecificTypes(options) &&
			((options.isMaxFiles && options.maxFiles > 1) || !options.isMaxFiles)}
		accept={hasSpecificTypes(options) && options.isSpecificTypes
			? options.specificTypes.map((i) => fileTypes[i.value].join(',')).join(',')
			: ''}
		maxSize={maxFileSizeMB * 1024 * 1024}
		{...disabled ? { containerClasses: 'cursor-not-allowed' } : {}}
	>
		{m.file_drop_prompt()}
	</Dropzone>

	{#each fileRejections as { file, errors }}
		<Alert.Root variant="destructive">
			<FileWarning size={16} />
			<Alert.Title>
				{file.name}
			</Alert.Title>
			<Alert.Description class="flex flex-col gap-1">
				{#each errors as { code, message }}
					<span>{fileErrorMessage(code, message)}</span>
				{/each}
			</Alert.Description>
		</Alert.Root>
	{/each}
{/if}
