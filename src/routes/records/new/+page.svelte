<script lang="ts">
	import { base } from '$app/paths';
	import BarcodeScanner from '$lib/components/BarcodeScanner.svelte';

	type DiscogsSearchResult = {
		id: number;
		title: string;
		year?: string;
		genre?: string[];
		style?: string[];
		format?: string[];
		thumb?: string;
		cover_image?: string;
	};

	type Phase = 'idle' | 'searching' | 'results' | 'error';

	let searchArtist = $state('');
	let searchAlbum = $state('');
	let acquiredAt = $state(new Date().toISOString().slice(0, 10));
	let phase = $state<Phase>('idle');
	let results = $state<DiscogsSearchResult[]>([]);
	let errorMsg = $state('');
	let showScanner = $state(false);
	let scannedBarcode = $state('');

	let savingId = $state<number | null>(null);
	let addedIds = $state<Set<number>>(new Set());
	let ownedIds = $state<Set<number>>(new Set());
	let rowErrors = $state<Record<number, string>>({});

	let manualArtist = $state('');
	let manualAlbum = $state('');
	let manualYear = $state('');
	let manualPhase = $state<'idle' | 'saving' | 'saved' | 'error'>('idle');
	let manualError = $state('');

	async function parseErrorMessage(res: Response): Promise<string> {
		const text = await res.text();
		try {
			const parsed = JSON.parse(text);
			return parsed.message ?? text;
		} catch {
			return text;
		}
	}

	async function runSearch(params: { artist?: string; album?: string; barcode?: string }) {
		phase = 'searching';
		errorMsg = '';
		results = [];
		addedIds = new Set();
		ownedIds = new Set();
		rowErrors = {};

		const qs = new URLSearchParams();
		if (params.artist) qs.set('artist', params.artist);
		if (params.album) qs.set('album', params.album);
		if (params.barcode) qs.set('barcode', params.barcode);

		try {
			const res = await fetch(`${base}/api/discogs/search?${qs}`);
			if (!res.ok) throw new Error(await parseErrorMessage(res));
			const data = await res.json();
			results = data.results;
			phase = 'results';
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : 'Search failed';
			phase = 'error';
		}
	}

	function search() {
		if (!searchArtist.trim() && !searchAlbum.trim()) return;
		scannedBarcode = '';
		runSearch({ artist: searchArtist, album: searchAlbum });
	}

	function onBarcodeDetected(code: string) {
		showScanner = false;
		scannedBarcode = code;
		runSearch({ barcode: code });
	}

	async function addResult(result: DiscogsSearchResult) {
		savingId = result.id;
		rowErrors = { ...rowErrors, [result.id]: '' };

		try {
			const res = await fetch(`${base}/api/records`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ discogsReleaseId: result.id, acquiredAt })
			});
			if (res.status === 409) {
				ownedIds = new Set([...ownedIds, result.id]);
			} else if (!res.ok) {
				throw new Error(await parseErrorMessage(res));
			} else {
				addedIds = new Set([...addedIds, result.id]);
			}
		} catch (e) {
			rowErrors = {
				...rowErrors,
				[result.id]: e instanceof Error ? e.message : 'Failed to save'
			};
		} finally {
			savingId = null;
		}
	}

	async function addManual() {
		if (!manualArtist.trim() || !manualAlbum.trim()) return;
		manualPhase = 'saving';
		manualError = '';

		try {
			const res = await fetch(`${base}/api/records`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					artistName: manualArtist,
					albumTitle: manualAlbum,
					releaseYear: manualYear ? parseInt(manualYear, 10) : undefined,
					acquiredAt
				})
			});
			if (res.status === 409) {
				manualError = 'You already own this record.';
				manualPhase = 'error';
			} else if (!res.ok) {
				throw new Error(await parseErrorMessage(res));
			} else {
				manualPhase = 'saved';
			}
		} catch (e) {
			manualError = e instanceof Error ? e.message : 'Failed to save';
			manualPhase = 'error';
		}
	}

	function formatMeta(r: DiscogsSearchResult): string {
		const parts = [r.year, ...(r.format ?? [])].filter(Boolean);
		return parts.join(' · ');
	}
</script>

{#if showScanner}
	<BarcodeScanner onDetected={onBarcodeDetected} onClose={() => (showScanner = false)} />
{/if}

<div class="mx-auto max-w-2xl">
	<h1 class="mb-2 text-3xl font-bold" style="color: var(--color-text);">Add a record</h1>
	<p class="mb-8 text-sm" style="color: var(--color-text-muted);">
		Search by artist/album or scan a barcode. We'll tell you right away if it's already in
		your collection.
	</p>

	<form
		onsubmit={(e) => {
			e.preventDefault();
			search();
		}}
		class="mb-4 flex flex-col gap-4"
	>
		<div class="flex gap-4">
			<div class="flex flex-1 flex-col gap-1">
				<label for="search-artist" class="text-sm font-medium" style="color: var(--color-text);">
					Search artist
				</label>
				<input
					id="search-artist"
					type="text"
					bind:value={searchArtist}
					placeholder="e.g. Fleetwood Mac"
					class="rounded border px-3 py-2 text-sm"
					style="background: var(--color-surface); border-color: var(--color-border); color: var(--color-text);"
				/>
			</div>
			<div class="flex flex-1 flex-col gap-1">
				<label for="search-album" class="text-sm font-medium" style="color: var(--color-text);">
					Search album
				</label>
				<div class="flex gap-2">
					<input
						id="search-album"
						type="text"
						bind:value={searchAlbum}
						placeholder="e.g. Rumours — partial titles work too"
						class="min-w-0 flex-1 rounded border px-3 py-2 text-sm"
						style="background: var(--color-surface); border-color: var(--color-border); color: var(--color-text);"
					/>
					<button
						type="button"
						onclick={() => (showScanner = true)}
						class="shrink-0 rounded border px-3 py-2 text-sm font-medium"
						style="border-color: var(--color-border); color: var(--color-text);"
					>
						📷 Scan
					</button>
				</div>
			</div>
		</div>

		{#if scannedBarcode}
			<p class="text-xs" style="color: var(--color-text-muted);">Scanned barcode: {scannedBarcode}</p>
		{/if}

		<div class="flex flex-col gap-1">
			<label for="acquired-input" class="text-sm font-medium" style="color: var(--color-text);">
				Date acquired
			</label>
			<input
				id="acquired-input"
				type="date"
				bind:value={acquiredAt}
				class="w-44 rounded border px-3 py-2 text-sm"
				style="background: var(--color-surface); border-color: var(--color-border); color: var(--color-text);"
			/>
		</div>

		<button
			type="submit"
			disabled={phase === 'searching'}
			class="rounded px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-50"
			style="background: var(--color-primary); color: var(--color-surface);"
		>
			{phase === 'searching' ? 'Searching…' : 'Search'}
		</button>
	</form>

	{#if phase === 'error'}
		<div class="mb-6 rounded border px-4 py-3 text-sm" style="border-color: #ef4444; color: #ef4444;">
			{errorMsg}
		</div>
	{/if}

	{#if phase === 'results'}
		{#if results.length === 0}
			<p class="mb-6 text-sm" style="color: var(--color-text-muted);">No matches found on Discogs.</p>
		{:else}
			<ul class="mb-6 flex flex-col gap-3">
				{#each results as result (result.id)}
					<li
						class="flex items-start justify-between gap-3 rounded border px-4 py-3"
						style="border-color: var(--color-border);"
					>
						<div class="flex items-start gap-3">
							{#if result.thumb}
								<img
									src={result.thumb}
									alt=""
									class="aspect-square h-14 w-14 max-w-none shrink-0 rounded object-cover"
								/>
							{/if}
							<div class="flex flex-col gap-1">
								<span class="font-semibold" style="color: var(--color-text);">{result.title}</span>
								<span class="text-sm" style="color: var(--color-text-muted);">{formatMeta(result)}</span>
								{#if rowErrors[result.id]}
									<span class="text-xs" style="color: #ef4444;">{rowErrors[result.id]}</span>
								{/if}
							</div>
						</div>

						{#if addedIds.has(result.id)}
							<span class="shrink-0 text-sm font-medium" style="color: var(--color-primary);">✓ Added</span>
						{:else if ownedIds.has(result.id)}
							<span
								class="shrink-0 rounded-full px-2 py-1 text-xs font-medium"
								style="background: var(--color-border); color: var(--color-text-muted);"
							>
								Already owned
							</span>
						{:else}
							<button
								onclick={() => addResult(result)}
								disabled={savingId === result.id}
								class="shrink-0 rounded px-3 py-1.5 text-sm font-medium transition-opacity disabled:opacity-50"
								style="background: var(--color-primary); color: var(--color-surface);"
							>
								{savingId === result.id ? 'Adding…' : 'Add'}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{/if}

	<div class="mb-4 flex items-center gap-3" style="color: var(--color-text-muted);">
		<hr class="flex-1" style="border-color: var(--color-border);" />
		<span class="text-xs">or add manually</span>
		<hr class="flex-1" style="border-color: var(--color-border);" />
	</div>

	<form
		onsubmit={(e) => {
			e.preventDefault();
			addManual();
		}}
		class="flex flex-col gap-4"
	>
		<div class="flex gap-4">
			<div class="flex flex-1 flex-col gap-1">
				<label for="manual-artist" class="text-sm font-medium" style="color: var(--color-text);">
					Artist
				</label>
				<input
					id="manual-artist"
					type="text"
					bind:value={manualArtist}
					required
					class="rounded border px-3 py-2 text-sm"
					style="background: var(--color-surface); border-color: var(--color-border); color: var(--color-text);"
				/>
			</div>
			<div class="flex flex-1 flex-col gap-1">
				<label for="manual-album" class="text-sm font-medium" style="color: var(--color-text);">
					Album
				</label>
				<input
					id="manual-album"
					type="text"
					bind:value={manualAlbum}
					required
					class="rounded border px-3 py-2 text-sm"
					style="background: var(--color-surface); border-color: var(--color-border); color: var(--color-text);"
				/>
			</div>
			<div class="flex w-28 flex-col gap-1">
				<label for="manual-year" class="text-sm font-medium" style="color: var(--color-text);">
					Year
				</label>
				<input
					id="manual-year"
					type="number"
					bind:value={manualYear}
					class="rounded border px-3 py-2 text-sm"
					style="background: var(--color-surface); border-color: var(--color-border); color: var(--color-text);"
				/>
			</div>
		</div>

		{#if manualPhase === 'saved'}
			<div
				class="rounded border px-4 py-3 text-sm"
				style="border-color: var(--color-primary); color: var(--color-text);"
			>
				Added to your collection!
			</div>
		{:else if manualPhase === 'error'}
			<div class="rounded border px-4 py-3 text-sm" style="border-color: #ef4444; color: #ef4444;">
				{manualError}
			</div>
		{/if}

		<button
			type="submit"
			disabled={manualPhase === 'saving'}
			class="self-start rounded px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-50"
			style="background: var(--color-surface-alt); border: 1px solid var(--color-border); color: var(--color-text);"
		>
			{manualPhase === 'saving' ? 'Adding…' : 'Add manually'}
		</button>
	</form>
</div>
