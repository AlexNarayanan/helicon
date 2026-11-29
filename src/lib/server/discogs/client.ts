import type { DiscogsRelease, DiscogsSearchResponse } from './types.js';

const BASE_URL = 'https://api.discogs.com';
const USER_AGENT = 'Helicon/1.0 +https://github.com';

class LRUCache {
	private cache = new Map<string, unknown>();
	private readonly maxSize: number;

	constructor(maxSize: number) {
		this.maxSize = maxSize;
	}

	get(key: string): unknown {
		if (!this.cache.has(key)) return undefined;
		const value = this.cache.get(key);
		this.cache.delete(key);
		this.cache.set(key, value);
		return value;
	}

	set(key: string, value: unknown): void {
		if (this.cache.has(key)) {
			this.cache.delete(key);
		} else if (this.cache.size >= this.maxSize) {
			const firstKey = this.cache.keys().next().value!;
			this.cache.delete(firstKey);
		}
		this.cache.set(key, value);
	}
}

class RateLimiter {
	private lastRequestTime = 0;
	private readonly minIntervalMs: number;

	constructor(rps: number) {
		this.minIntervalMs = Number.isFinite(rps) ? 1000 / rps : 0;
	}

	async acquire(): Promise<void> {
		if (this.minIntervalMs === 0) return;
		const now = Date.now();
		const wait = this.lastRequestTime + this.minIntervalMs - now;
		if (wait > 0) await new Promise((r) => setTimeout(r, wait));
		this.lastRequestTime = Date.now();
	}
}

export interface DiscogsClientOptions {
	token?: string;
	rps?: number;
	cacheSize?: number;
	maxRetries?: number;
	retryDelayMs?: number;
}

export function createDiscogsClient(options: DiscogsClientOptions = {}) {
	const token = options.token ?? process.env.DISCOGS_API_TOKEN ?? '';
	const rateLimiter = new RateLimiter(options.rps ?? 1);
	const cache = new LRUCache(options.cacheSize ?? 200);
	const maxRetries = options.maxRetries ?? 3;
	const retryDelayMs = options.retryDelayMs ?? 1000;

	async function fetchJson<T>(
		path: string,
		params: Record<string, string | number> = {}
	): Promise<T> {
		const url = new URL(`${BASE_URL}${path}`);
		for (const [k, v] of Object.entries(params)) {
			url.searchParams.set(k, String(v));
		}
		const cacheKey = url.toString();

		const cached = cache.get(cacheKey);
		if (cached !== undefined) return cached as T;

		await rateLimiter.acquire();

		let lastError: Error | undefined;
		for (let attempt = 0; attempt <= maxRetries; attempt++) {
			if (attempt > 0) {
				await new Promise((r) => setTimeout(r, retryDelayMs * 2 ** (attempt - 1)));
			}

			const response = await fetch(url.toString(), {
				headers: {
					Authorization: `Discogs token=${token}`,
					'User-Agent': USER_AGENT,
					Accept: 'application/json'
				}
			});

			if (response.ok) {
				const data = (await response.json()) as T;
				cache.set(cacheKey, data);
				return data;
			}

			if (response.status === 429 || response.status >= 500) {
				lastError = new Error(`Discogs API error: ${response.status} ${response.statusText}`);
				continue;
			}

			throw new Error(`Discogs API error: ${response.status} ${response.statusText}`);
		}

		throw lastError ?? new Error('Discogs request failed');
	}

	return {
		searchReleases(params: {
			artist?: string;
			releaseTitle?: string;
			barcode?: string;
			page?: number;
		}): Promise<DiscogsSearchResponse> {
			const raw: Record<string, string | number> = { type: 'release', page: params.page ?? 1 };
			if (params.artist) raw.artist = params.artist;
			if (params.releaseTitle) raw.release_title = params.releaseTitle;
			if (params.barcode) raw.barcode = params.barcode;
			return fetchJson('/database/search', raw);
		},

		getRelease(id: number): Promise<DiscogsRelease> {
			return fetchJson(`/releases/${id}`);
		}
	};
}

export type DiscogsClient = ReturnType<typeof createDiscogsClient>;
