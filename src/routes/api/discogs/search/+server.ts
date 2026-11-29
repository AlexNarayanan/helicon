import { json, error } from '@sveltejs/kit';
import { createDiscogsClient } from '$lib/server/discogs/client.js';
import { dedupeSearchResults } from '$lib/server/records.js';

export async function GET({ url }) {
	const artist = url.searchParams.get('artist') ?? undefined;
	const album = url.searchParams.get('album') ?? undefined;
	const barcode = url.searchParams.get('barcode') ?? undefined;
	if (!artist && !album && !barcode) throw error(400, 'artist, album, or barcode is required');

	const client = createDiscogsClient();

	try {
		const response = await client.searchReleases({ artist, releaseTitle: album, barcode });
		return json({ results: dedupeSearchResults(response.results) });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Search failed';
		if (msg.includes('429')) throw error(429, 'Discogs rate limit hit — try again in a moment');
		if (msg.includes('401')) throw error(502, 'Invalid Discogs token — check DISCOGS_API_TOKEN');
		throw error(502, msg);
	}
}
