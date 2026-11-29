<script lang="ts">
	import { onMount } from 'svelte';
	import { base } from '$app/paths';

	type Record_ = {
		id: number;
		artistName: string;
		albumTitle: string;
		releaseYear: number | null;
		coverArtUrl: string | null;
		acquiredAt: string;
	};

	let records = $state<Record_[]>([]);
	let loading = $state(true);
	let errorMsg = $state('');

	function formatDate(dateStr: string): string {
		const [year, month, day] = dateStr.split('-');
		const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
		return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
	}

	onMount(async () => {
		try {
			const res = await fetch(`${base}/api/records`);
			if (!res.ok) throw new Error(await res.text());
			records = await res.json();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Failed to load records';
		} finally {
			loading = false;
		}
	});
</script>

<div class="mx-auto max-w-4xl">
	<div class="mb-8 flex items-center justify-between">
		<h1 class="text-3xl font-bold" style="color: var(--color-text);">Records</h1>
		<a
			href="{base}/records/new"
			class="rounded px-4 py-2 text-sm font-semibold"
			style="background-color: var(--color-primary); color: var(--color-surface);"
		>
			+ Add record
		</a>
	</div>

	{#if loading}
		<p style="color: var(--color-text-muted);">Loading…</p>
	{:else if errorMsg}
		<p style="color: #ef4444;">{errorMsg}</p>
	{:else if records.length === 0}
		<p style="color: var(--color-text-muted);">No records cataloged yet.</p>
	{:else}
		<div
			class="overflow-hidden rounded-lg"
			style="background-color: var(--color-surface-alt); border: 1px solid var(--color-border);"
		>
			<table class="w-full border-collapse text-sm">
				<thead>
					<tr style="border-bottom: 1px solid var(--color-border);">
						<th class="px-4 py-3" aria-hidden="true"></th>
						<th class="px-4 py-3 text-left font-semibold" style="color: var(--color-text-muted);"
							>Artist</th
						>
						<th class="px-4 py-3 text-left font-semibold" style="color: var(--color-text-muted);"
							>Album</th
						>
						<th class="px-4 py-3 text-left font-semibold" style="color: var(--color-text-muted);"
							>Year</th
						>
						<th class="px-4 py-3 text-left font-semibold" style="color: var(--color-text-muted);"
							>Acquired</th
						>
					</tr>
				</thead>
				<tbody>
					{#each records as rec (rec.id)}
						<tr data-testid="record-row" style="border-bottom: 1px solid var(--color-border);">
							<td class="px-4 py-3">
								{#if rec.coverArtUrl}
									<img
										src={rec.coverArtUrl}
										alt=""
										class="aspect-square h-10 w-10 max-w-none shrink-0 rounded object-cover"
									/>
								{:else}
									<div
										class="aspect-square h-10 w-10 rounded"
										style="background: var(--color-border);"
									></div>
								{/if}
							</td>
							<td class="px-4 py-3">
								<a
									href="{base}/records/{rec.id}"
									class="font-medium hover:underline"
									style="color: var(--color-text);"
								>
									{rec.artistName}
								</a>
							</td>
							<td class="px-4 py-3" style="color: var(--color-text-muted);">{rec.albumTitle}</td>
							<td class="px-4 py-3" style="color: var(--color-text-muted);"
								>{rec.releaseYear ?? '—'}</td
							>
							<td class="px-4 py-3" style="color: var(--color-text-muted);"
								>{formatDate(rec.acquiredAt)}</td
							>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
