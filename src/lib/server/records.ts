import { and, eq } from 'drizzle-orm';
import type { DB } from './db/index.js';
import { records } from './db/schema.js';
import type { DiscogsRelease, DiscogsSearchResult } from './discogs/types.js';

export function normalizeArtistName(name: string): string {
	return name
		.toLowerCase()
		.replace(/[^a-z0-9 ]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function normalizeAlbumTitle(title: string): string {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9 ]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function parseDiscogsArtistName(release: DiscogsRelease): string {
	return release.artists
		.map((a) => a.name.replace(/\s\(\d+\)$/, ''))
		.join(', ');
}

function parseDiscogsFormat(release: DiscogsRelease): string {
	if (!release.formats?.length) return '';
	return release.formats
		.map((f) => [f.name, ...(f.descriptions ?? [])].join(', '))
		.join('; ');
}

function parseDiscogsCoverArtUrl(release: DiscogsRelease): string {
	const primary = release.images?.find((img) => img.type === 'primary');
	return primary?.uri ?? release.images?.[0]?.uri ?? '';
}

export interface ParsedDiscogsRelease {
	artistName: string;
	albumTitle: string;
	releaseYear: number | null;
	format: string;
	genres: string[];
	coverArtUrl: string;
	discogsReleaseId: number;
	discogsMasterId: number | null;
}

export function parseDiscogsRelease(release: DiscogsRelease): ParsedDiscogsRelease {
	return {
		artistName: parseDiscogsArtistName(release),
		albumTitle: release.title,
		releaseYear: release.year ?? null,
		format: parseDiscogsFormat(release),
		genres: [...(release.genres ?? []), ...(release.styles ?? [])],
		coverArtUrl: parseDiscogsCoverArtUrl(release),
		discogsReleaseId: release.id,
		discogsMasterId: release.master_id ?? null
	};
}

/**
 * Discogs search returns one row per pressing/reissue/format of the same album,
 * which is noise for our purposes (we dedup by artist+title, not pressing — see
 * ADR 0001). Collapse them to one result per master release, falling back to the
 * normalized combined title for the rare release with no master group.
 */
export function dedupeSearchResults(results: DiscogsSearchResult[]): DiscogsSearchResult[] {
	const seen = new Set<string>();
	const deduped: DiscogsSearchResult[] = [];
	for (const r of results) {
		const key = r.master_id ? `master:${r.master_id}` : `title:${normalizeAlbumTitle(r.title)}`;
		if (seen.has(key)) continue;
		seen.add(key);
		deduped.push(r);
	}
	return deduped;
}

export async function findExistingRecord(
	db: DB,
	userId: number,
	artistName: string,
	albumTitle: string
) {
	const [row] = await db
		.select()
		.from(records)
		.where(
			and(
				eq(records.userId, userId),
				eq(records.normalizedArtistName, normalizeArtistName(artistName)),
				eq(records.normalizedAlbumTitle, normalizeAlbumTitle(albumTitle))
			)
		)
		.limit(1);
	return row ?? null;
}

export async function saveRecordFromDiscogsRelease(
	db: DB,
	params: {
		userId: number;
		release: DiscogsRelease;
		acquiredAt: string;
	}
) {
	const parsed = parseDiscogsRelease(params.release);

	const existing = await findExistingRecord(db, params.userId, parsed.artistName, parsed.albumTitle);
	if (existing) throw new Error('Already in your collection');

	const [row] = await db
		.insert(records)
		.values({
			userId: params.userId,
			artistName: parsed.artistName,
			albumTitle: parsed.albumTitle,
			normalizedArtistName: normalizeArtistName(parsed.artistName),
			normalizedAlbumTitle: normalizeAlbumTitle(parsed.albumTitle),
			releaseYear: parsed.releaseYear,
			format: parsed.format,
			genres: parsed.genres,
			coverArtUrl: parsed.coverArtUrl,
			discogsReleaseId: parsed.discogsReleaseId,
			discogsMasterId: parsed.discogsMasterId,
			rawJson: params.release as unknown as Record<string, unknown>,
			acquiredAt: params.acquiredAt,
			updatedAt: new Date()
		})
		.returning({ id: records.id });

	return { recordId: row.id };
}

export async function saveManualRecord(
	db: DB,
	params: {
		userId: number;
		artistName: string;
		albumTitle: string;
		releaseYear?: number | null;
		acquiredAt: string;
	}
) {
	const existing = await findExistingRecord(db, params.userId, params.artistName, params.albumTitle);
	if (existing) throw new Error('Already in your collection');

	const [row] = await db
		.insert(records)
		.values({
			userId: params.userId,
			artistName: params.artistName,
			albumTitle: params.albumTitle,
			normalizedArtistName: normalizeArtistName(params.artistName),
			normalizedAlbumTitle: normalizeAlbumTitle(params.albumTitle),
			releaseYear: params.releaseYear ?? null,
			acquiredAt: params.acquiredAt,
			updatedAt: new Date()
		})
		.returning({ id: records.id });

	return { recordId: row.id };
}
