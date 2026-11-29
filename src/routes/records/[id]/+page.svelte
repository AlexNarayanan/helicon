<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';

	let { data } = $props();

	type RecordDetail = {
		id: number;
		artistName: string;
		albumTitle: string;
		releaseYear: number | null;
		format: string | null;
		genres: string[] | null;
		coverArtUrl: string | null;
		acquiredAt: string;
	};

	let record = $state<RecordDetail | null>(null);
	let loading = $state(true);
	let errorMsg = $state('');
	let deleting = $state(false);

	function formatDate(dateStr: string): string {
		const [year, month, day] = dateStr.split('-');
		const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
	}

	async function deleteRecord() {
		if (!record) return;
		deleting = true;
		try {
			const res = await fetch(`${base}/api/records/${record.id}`, { method: 'DELETE' });
			if (!res.ok) throw new Error(await res.text());
			goto(`${base}/records`);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Failed to delete record';
			deleting = false;
		}
	}

	onMount(async () => {
		try {
			const res = await fetch(`${base}/api/records/${data.id}`);
			if (!res.ok) throw new Error(await res.text());
			record = await res.json();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Failed to load record';
		} finally {
			loading = false;
		}
	});
</script>

<div class="mx-auto max-w-2xl">
	{#if loading}
		<p style="color: var(--color-text-muted);">Loading…</p>
	{:else if errorMsg}
		<p style="color: #ef4444;">{errorMsg}</p>
	{:else if record}
		<div class="mb-8 flex items-start gap-4">
			{#if record.coverArtUrl}
				<img
				src={record.coverArtUrl}
				alt=""
				class="aspect-square h-32 w-32 max-w-none shrink-0 rounded object-cover"
			/>
			{/if}
			<div>
				<h1 class="text-3xl font-bold" style="color: var(--color-text);">{record.albumTitle}</h1>
				<p class="text-lg" style="color: var(--color-text-muted);">{record.artistName}</p>
			</div>
		</div>

		<dl class="mb-8 flex flex-col gap-2 text-sm">
			<div class="flex gap-2">
				<dt class="w-32 font-semibold" style="color: var(--color-text-muted);">Year</dt>
				<dd style="color: var(--color-text);">{record.releaseYear ?? '—'}</dd>
			</div>
			<div class="flex gap-2">
				<dt class="w-32 font-semibold" style="color: var(--color-text-muted);">Format</dt>
				<dd style="color: var(--color-text);">{record.format || '—'}</dd>
			</div>
			<div class="flex gap-2">
				<dt class="w-32 font-semibold" style="color: var(--color-text-muted);">Genre/Style</dt>
				<dd style="color: var(--color-text);">{record.genres?.join(', ') || '—'}</dd>
			</div>
			<div class="flex gap-2">
				<dt class="w-32 font-semibold" style="color: var(--color-text-muted);">Acquired</dt>
				<dd style="color: var(--color-text);">{formatDate(record.acquiredAt)}</dd>
			</div>
		</dl>

		<button
			onclick={deleteRecord}
			disabled={deleting}
			class="rounded border px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-50"
			style="border-color: #ef4444; color: #ef4444;"
		>
			{deleting ? 'Removing…' : 'Remove from collection'}
		</button>
	{/if}
</div>
