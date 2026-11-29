import { describe, expect, it } from 'vitest';
import {
	normalizeArtistName,
	normalizeAlbumTitle,
	parseDiscogsRelease,
	dedupeSearchResults
} from '../src/lib/server/records.js';
import type { DiscogsRelease, DiscogsSearchResult } from '../src/lib/server/discogs/types.js';
import releaseDetailFixture from './fixtures/discogs/release-detail.json';

describe('normalizeArtistName', () => {
	it('lowercases and strips punctuation', () => {
		expect(normalizeArtistName('Fleetwood Mac')).toBe('fleetwood mac');
		expect(normalizeArtistName("Guns N' Roses")).toBe('guns n roses');
	});

	it('collapses multiple spaces', () => {
		expect(normalizeArtistName('The   National')).toBe('the national');
	});
});

describe('normalizeAlbumTitle', () => {
	it('lowercases and strips punctuation', () => {
		expect(normalizeAlbumTitle('Rumours')).toBe('rumours');
		expect(normalizeAlbumTitle("Guy's House (Deluxe)")).toBe('guys house deluxe');
	});

	it('treats differently-punctuated titles as the same dedup key', () => {
		expect(normalizeAlbumTitle('OK Computer')).toBe(normalizeAlbumTitle('OK  Computer!'));
	});
});

describe('parseDiscogsRelease', () => {
	it('parses artist, title, year, format, genres/styles, and cover art from a release', () => {
		const parsed = parseDiscogsRelease(releaseDetailFixture as DiscogsRelease);
		expect(parsed.artistName).toBe('Fleetwood Mac');
		expect(parsed.albumTitle).toBe('Rumours');
		expect(parsed.releaseYear).toBe(1977);
		expect(parsed.format).toBe('Vinyl, LP, Album');
		expect(parsed.genres).toEqual(['Rock', 'Pop Rock', 'Classic Rock']);
		expect(parsed.coverArtUrl).toBe('https://img.discogs.com/cover-rumours-full.jpg');
		expect(parsed.discogsReleaseId).toBe(1079748);
		expect(parsed.discogsMasterId).toBe(9282);
	});

	it('strips Discogs disambiguation suffixes and joins multiple artists', () => {
		const release: DiscogsRelease = {
			id: 1,
			title: 'Various Hits',
			artists: [
				{ name: 'Madonna (2)', id: 1 },
				{ name: 'Prince (3)', id: 2 }
			]
		};
		const parsed = parseDiscogsRelease(release);
		expect(parsed.artistName).toBe('Madonna, Prince');
	});

	it('falls back to empty format/cover art when the release has none', () => {
		const release: DiscogsRelease = { id: 2, title: 'No Metadata', artists: [{ name: 'Unknown', id: 1 }] };
		const parsed = parseDiscogsRelease(release);
		expect(parsed.format).toBe('');
		expect(parsed.coverArtUrl).toBe('');
		expect(parsed.genres).toEqual([]);
		expect(parsed.releaseYear).toBeNull();
		expect(parsed.discogsMasterId).toBeNull();
	});
});

describe('dedupeSearchResults', () => {
	function result(overrides: Partial<DiscogsSearchResult>): DiscogsSearchResult {
		return { id: 1, type: 'release', title: 'Some Album', ...overrides };
	}

	it('collapses multiple pressings/reissues sharing a master_id to one result', () => {
		const results = [
			result({ id: 1, master_id: 500, format: ['Vinyl', 'LP'] }),
			result({ id: 2, master_id: 500, format: ['Vinyl', 'LP', 'Reissue'] }),
			result({ id: 3, master_id: 500, format: ['CD'] })
		];
		const deduped = dedupeSearchResults(results);
		expect(deduped).toHaveLength(1);
		expect(deduped[0].id).toBe(1);
	});

	it('keeps results with different master_ids separate', () => {
		const results = [result({ id: 1, master_id: 500 }), result({ id: 2, master_id: 600 })];
		expect(dedupeSearchResults(results)).toHaveLength(2);
	});

	it('falls back to normalized title matching when master_id is absent', () => {
		const results = [
			result({ id: 1, title: 'King Gizzard - Petrodragonic Apocalypse' }),
			result({ id: 2, title: 'King Gizzard - Petrodragonic Apocalypse!' })
		];
		expect(dedupeSearchResults(results)).toHaveLength(1);
	});

	it('does not collapse a master_id match with a title-only fallback match', () => {
		const results = [result({ id: 1, master_id: 500, title: 'A' }), result({ id: 2, title: 'A' })];
		expect(dedupeSearchResults(results)).toHaveLength(2);
	});
});
