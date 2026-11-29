import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createDiscogsClient } from '../../src/lib/server/discogs/client.js';
import searchReleaseFixture from '../fixtures/discogs/search-release.json';
import releaseDetailFixture from '../fixtures/discogs/release-detail.json';

const DISCOGS_BASE = 'https://api.discogs.com';

const mswServer = setupServer(
	http.get(`${DISCOGS_BASE}/database/search`, () => HttpResponse.json(searchReleaseFixture)),
	http.get(`${DISCOGS_BASE}/releases/1079748`, () => HttpResponse.json(releaseDetailFixture))
);

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }));
afterEach(() => mswServer.resetHandlers());
afterAll(() => mswServer.close());

describe('searchReleases', () => {
	it('searches by artist and release title', async () => {
		let capturedUrl: URL | undefined;
		mswServer.use(
			http.get(`${DISCOGS_BASE}/database/search`, ({ request }) => {
				capturedUrl = new URL(request.url);
				return HttpResponse.json(searchReleaseFixture);
			})
		);
		const client = createDiscogsClient({ token: 'test', rps: Infinity });
		const results = await client.searchReleases({ artist: 'Fleetwood Mac', releaseTitle: 'Rumours' });
		expect(results.results).toHaveLength(1);
		expect(results.results[0].title).toBe('Fleetwood Mac - Rumours');
		expect(capturedUrl?.searchParams.get('artist')).toBe('Fleetwood Mac');
		expect(capturedUrl?.searchParams.get('release_title')).toBe('Rumours');
	});

	it('searches by release title alone, for partial album-only lookups', async () => {
		let capturedUrl: URL | undefined;
		mswServer.use(
			http.get(`${DISCOGS_BASE}/database/search`, ({ request }) => {
				capturedUrl = new URL(request.url);
				return HttpResponse.json(searchReleaseFixture);
			})
		);
		const client = createDiscogsClient({ token: 'test', rps: Infinity });
		await client.searchReleases({ releaseTitle: 'Rumou' });
		expect(capturedUrl?.searchParams.get('release_title')).toBe('Rumou');
		expect(capturedUrl?.searchParams.has('artist')).toBe(false);
	});

	it('passes barcode as a search param', async () => {
		let capturedUrl: URL | undefined;
		mswServer.use(
			http.get(`${DISCOGS_BASE}/database/search`, ({ request }) => {
				capturedUrl = new URL(request.url);
				return HttpResponse.json(searchReleaseFixture);
			})
		);
		const client = createDiscogsClient({ token: 'test', rps: Infinity });
		await client.searchReleases({ barcode: '7599273412' });
		expect(capturedUrl?.searchParams.get('barcode')).toBe('7599273412');
		expect(capturedUrl?.searchParams.get('type')).toBe('release');
	});

	it('authenticates with the Discogs token header', async () => {
		let capturedAuth: string | null = null;
		mswServer.use(
			http.get(`${DISCOGS_BASE}/database/search`, ({ request }) => {
				capturedAuth = request.headers.get('Authorization');
				return HttpResponse.json(searchReleaseFixture);
			})
		);
		const client = createDiscogsClient({ token: 'my-token', rps: Infinity });
		await client.searchReleases({ releaseTitle: 'Rumours' });
		expect(capturedAuth).toBe('Discogs token=my-token');
	});
});

describe('getRelease', () => {
	it('fetches the full release detail by id', async () => {
		const client = createDiscogsClient({ token: 'test', rps: Infinity });
		const release = await client.getRelease(1079748);
		expect(release.title).toBe('Rumours');
		expect(release.artists[0].name).toBe('Fleetwood Mac');
	});
});
