import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from '../../src/lib/server/db/schema.js';

let container: StartedPostgreSqlContainer;
let client: postgres.Sql;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
	container = await new PostgreSqlContainer('postgres:16-alpine').start();
	client = postgres(container.getConnectionUri());
	db = drizzle(client, { schema });
	await migrate(db, { migrationsFolder: './drizzle/migrations' });
}, 60_000);

afterAll(async () => {
	await client.end();
	await container.stop();
});

describe('records table', () => {
	it('inserts and reads a record', async () => {
		const [user] = await db.insert(schema.users).values({ displayName: 'Collector' }).returning();

		const [record] = await db
			.insert(schema.records)
			.values({
				userId: user.id,
				artistName: 'Fleetwood Mac',
				albumTitle: 'Rumours',
				normalizedArtistName: 'fleetwood mac',
				normalizedAlbumTitle: 'rumours',
				acquiredAt: '2026-01-01'
			})
			.returning();

		expect(record.id).toBeTypeOf('number');
		expect(record.artistName).toBe('Fleetwood Mac');
	});

	it('rejects duplicate (user_id, normalized_artist_name, normalized_album_title)', async () => {
		const [user] = await db.insert(schema.users).values({ displayName: 'Dup Collector' }).returning();

		await db.insert(schema.records).values({
			userId: user.id,
			artistName: 'Radiohead',
			albumTitle: 'OK Computer',
			normalizedArtistName: 'radiohead',
			normalizedAlbumTitle: 'ok computer',
			acquiredAt: '2026-01-01'
		});

		await expect(
			db.insert(schema.records).values({
				userId: user.id,
				artistName: 'Radiohead',
				albumTitle: 'OK Computer',
				normalizedArtistName: 'radiohead',
				normalizedAlbumTitle: 'ok computer',
				acquiredAt: '2026-06-01'
			})
		).rejects.toThrow();
	});

	it('records_user_id_idx is present', async () => {
		const rows = await client`
      SELECT indexname FROM pg_indexes
      WHERE tablename = 'records' AND indexname = 'records_user_id_idx'
    `;
		expect(rows.length).toBe(1);
	});
});
