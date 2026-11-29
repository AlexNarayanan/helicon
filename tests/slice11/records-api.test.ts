import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '../../src/lib/server/db/schema.js';
import {
	findExistingRecord,
	saveManualRecord,
	saveRecordFromDiscogsRelease
} from '../../src/lib/server/records.js';
import type { DiscogsRelease } from '../../src/lib/server/discogs/types.js';
import releaseDetailFixture from '../fixtures/discogs/release-detail.json';

let container: StartedPostgreSqlContainer;
let client: postgres.Sql;
let db: ReturnType<typeof drizzle<typeof schema>>;
let userId: number;

beforeAll(async () => {
	container = await new PostgreSqlContainer('postgres:16-alpine').start();
	client = postgres(container.getConnectionUri());
	db = drizzle(client, { schema });
	await migrate(db, { migrationsFolder: './drizzle/migrations' });
	const [user] = await db.insert(schema.users).values({ displayName: 'Test Fan' }).returning();
	userId = user.id;
}, 60_000);

afterAll(async () => {
	await client.end();
	await container.stop();
});

beforeEach(async () => {
	await db.delete(schema.records);
});

describe('saveRecordFromDiscogsRelease', () => {
	it('saves a record parsed from a Discogs release', async () => {
		const result = await saveRecordFromDiscogsRelease(db, {
			userId,
			release: releaseDetailFixture as DiscogsRelease,
			acquiredAt: '2026-01-15'
		});
		expect(result.recordId).toBeTypeOf('number');

		const [row] = await db.select().from(schema.records);
		expect(row.artistName).toBe('Fleetwood Mac');
		expect(row.albumTitle).toBe('Rumours');
		expect(row.releaseYear).toBe(1977);
		expect(row.acquiredAt).toBe('2026-01-15');
		expect(row.discogsReleaseId).toBe(1079748);
	});

	it('rejects adding the same artist+album twice', async () => {
		await saveRecordFromDiscogsRelease(db, {
			userId,
			release: releaseDetailFixture as DiscogsRelease,
			acquiredAt: '2026-01-15'
		});
		await expect(
			saveRecordFromDiscogsRelease(db, {
				userId,
				release: releaseDetailFixture as DiscogsRelease,
				acquiredAt: '2026-02-01'
			})
		).rejects.toThrow('Already in your collection');

		const rows = await db.select().from(schema.records);
		expect(rows).toHaveLength(1);
	});
});

describe('saveManualRecord', () => {
	it('saves a manually-entered record', async () => {
		const result = await saveManualRecord(db, {
			userId,
			artistName: 'Boards of Canada',
			albumTitle: 'Music Has the Right to Children',
			releaseYear: 1998,
			acquiredAt: '2026-03-01'
		});
		expect(result.recordId).toBeTypeOf('number');

		const [row] = await db.select().from(schema.records);
		expect(row.artistName).toBe('Boards of Canada');
		expect(row.discogsReleaseId).toBeNull();
	});

	it('is caught by the same dedup key as a Discogs-sourced record', async () => {
		await saveRecordFromDiscogsRelease(db, {
			userId,
			release: releaseDetailFixture as DiscogsRelease,
			acquiredAt: '2026-01-15'
		});
		await expect(
			saveManualRecord(db, {
				userId,
				artistName: 'fleetwood mac',
				albumTitle: 'RUMOURS!!',
				acquiredAt: '2026-04-01'
			})
		).rejects.toThrow('Already in your collection');
	});
});

describe('findExistingRecord', () => {
	it('matches regardless of case/punctuation differences', async () => {
		await saveManualRecord(db, {
			userId,
			artistName: 'Guns N\' Roses',
			albumTitle: "Appetite for Destruction",
			acquiredAt: '2026-01-01'
		});
		const found = await findExistingRecord(db, userId, 'guns n roses', 'APPETITE FOR DESTRUCTION!');
		expect(found).not.toBeNull();
	});

	it('returns null when nothing matches', async () => {
		const found = await findExistingRecord(db, userId, 'Nobody', 'Nothing');
		expect(found).toBeNull();
	});
});
