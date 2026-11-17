import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from 'astro:env/server';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

function createDb() {
	return drizzle({ client: neon(DATABASE_URL), schema });
}

export type Db = ReturnType<typeof createDb>;

let db: Db | undefined;

/** Neon's HTTP driver holds no connection, so one instance can safely serve every request. */
export function getDb(): Db {
	return (db ??= createDb());
}
