<script lang="ts">
	import { onMount } from 'svelte';
	import { base } from '$app/paths';

	type ReportType = 'mostOwnedArtists' | 'collectionGrowth';

	const REPORT_LABELS: Record<ReportType, string> = {
		mostOwnedArtists: 'Most-owned artists',
		collectionGrowth: 'Collection growth over time'
	};

	type ArtistRow = { artistName: string; recordCount: number };
	type GrowthRow = { month: string; recordCount: number };

	let reportType = $state<ReportType>('mostOwnedArtists');
	let results = $state<(ArtistRow | GrowthRow)[]>([]);
	let loading = $state(true);
	let errorMsg = $state('');

	const maxCount = $derived(
		results.length ? Math.max(...results.map((r) => r.recordCount)) : 0
	);

	async function fetchReport() {
		loading = true;
		errorMsg = '';
		try {
			const res = await fetch(`${base}/api/reports?type=${reportType}`);
			if (!res.ok) throw new Error(await res.text());
			results = await res.json();
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Failed to load report';
		} finally {
			loading = false;
		}
	}

	onMount(fetchReport);
</script>

<div class="mx-auto max-w-2xl">
	<h1 class="mb-8 text-3xl font-bold" style="color: var(--color-text);">Reports</h1>

	<div class="mb-6">
		<label
			for="report-type"
			class="mb-1 block text-xs font-semibold uppercase tracking-wide"
			style="color: var(--color-text-muted);"
		>
			Report
		</label>
		<select
			id="report-type"
			bind:value={reportType}
			onchange={fetchReport}
			class="rounded border px-3 py-2 text-sm"
			style="background-color: var(--color-surface-alt); color: var(--color-text); border-color: var(--color-border);"
			data-testid="report-type-select"
		>
			{#each Object.entries(REPORT_LABELS) as [value, label]}
				<option {value}>{label}</option>
			{/each}
		</select>
	</div>

	{#if loading}
		<p style="color: var(--color-text-muted);">Loading…</p>
	{:else if errorMsg}
		<p style="color: #ef4444;">{errorMsg}</p>
	{:else if results.length === 0}
		<p style="color: var(--color-text-muted);">No records in your collection yet.</p>
	{:else}
		<div
			class="flex flex-col gap-2 rounded-lg p-4"
			style="background-color: var(--color-surface-alt); border: 1px solid var(--color-border);"
			data-testid="report-results"
		>
			{#each results as row (reportType === 'mostOwnedArtists' ? (row as ArtistRow).artistName : (row as GrowthRow).month)}
				<div class="flex items-center gap-3 text-sm" data-testid="report-row">
					<span class="w-32 shrink-0 truncate" style="color: var(--color-text);">
						{reportType === 'mostOwnedArtists' ? (row as ArtistRow).artistName : (row as GrowthRow).month}
					</span>
					<div class="h-4 flex-1 overflow-hidden rounded" style="background: var(--color-border);">
						<div
							class="h-full rounded"
							style="background: var(--color-primary); width: {(row.recordCount / maxCount) * 100}%;"
						></div>
					</div>
					<span class="w-8 shrink-0 text-right" style="color: var(--color-text-muted);"
						>{row.recordCount}</span
					>
				</div>
			{/each}
		</div>
	{/if}
</div>
