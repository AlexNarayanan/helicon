import { json, error } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import { db } from '$lib/server/db/index.js';
import { records } from '$lib/server/db/schema.js';
import { createDiscogsClient } from '$lib/server/discogs/client.js';
import { saveManualRecord, saveRecordFromDiscogsRelease } from '$lib/server/records.js';

const SENTINEL_USER_ID = 1;

export async function GET() {
	const rows = await db
		.select()
		.from(records)
		.where(eq(records.userId, SENTINEL_USER_ID))
		.orderBy(desc(records.acquiredAt));

	return json(rows);
}

export async function POST({ request }) {
	const body = await request.json();
	const { discogsReleaseId, artistName, albumTitle, releaseYear, acquiredAt } = body;

	const today = new Date().toISOString().slice(0, 10);

	if (discogsReleaseId) {
		const client = createDiscogsClient();
		try {
			const release = await client.getRelease(discogsReleaseId);
			const result = await saveRecordFromDiscogsRelease(db, {
				userId: SENTINEL_USER_ID,
				release,
				acquiredAt: acquiredAt ?? today
			});
			return json(result, { status: 201 });
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Failed to save record';
			if (msg.includes('Already in your collection')) throw error(409, msg);
			if (msg.includes('429')) throw error(429, 'Discogs rate limit hit — try again in a moment');
			if (msg.includes('401')) throw error(502, 'Invalid Discogs token — check DISCOGS_API_TOKEN');
			throw error(502, msg);
		}
	}

	if (!artistName || !albumTitle) {
		throw error(400, 'artistName and albumTitle are required');
	}

	try {
		const result = await saveManualRecord(db, {
			userId: SENTINEL_USER_ID,
			artistName,
			albumTitle,
			releaseYear: releaseYear ?? null,
			acquiredAt: acquiredAt ?? today
		});
		return json(result, { status: 201 });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Failed to save record';
		if (msg.includes('Already in your collection')) throw error(409, msg);
		throw error(502, msg);
	}
}
