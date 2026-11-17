import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

if (!process.env.DATABASE_URL) {
	throw new Error('DATABASE_URL is not set. Copy .env.example to .env and add your Neon connection string.');
}

export default defineConfig({
	dialect: 'postgresql',
	schema: './src/lib/db/schema.ts',
	out: './db/migrations',
	// neon_auth is owned by Neon Auth: keep introspection, push and studio to the app's own schema.
	schemaFilter: ['public'],
	dbCredentials: { url: process.env.DATABASE_URL },
	strict: true,
	verbose: true,
});
