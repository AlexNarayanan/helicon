import { json, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '$lib/server/db/index.js';
import { records } from '$lib/server/db/schema.js';

export async function GET({ params }) {
	const id = parseInt(params.id);
	if (isNaN(id)) throw error(400, 'Invalid ID');

	const [row] = await db.select().from(records).where(eq(records.id, id));
	if (!row) throw error(404, 'Record not found');
	return json(row);
}

export async function DELETE({ params }) {
	const id = parseInt(params.id);
	if (isNaN(id)) throw error(400, 'Invalid ID');

	const [deleted] = await db.delete(records).where(eq(records.id, id)).returning({ id: records.id });
	if (!deleted) throw error(404, 'Record not found');
	return json({ id: deleted.id });
}
