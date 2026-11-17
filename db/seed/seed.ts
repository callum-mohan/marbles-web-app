/**
 * Syncs the catalogue (categories, products, options, variants) from the JSON files in this folder.
 * Safe to re-run: rows are upserted by their natural keys, options removed from the JSON are deleted,
 * and existing stock levels are never overwritten. Usage: `npm run db:seed`.
 */
import 'dotenv/config';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { z } from 'astro/zod';
import { and, eq, isNotNull, isNull, notInArray, or, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import pg from 'pg';
import * as schema from '../../src/lib/db/schema';
import { categorySchema, type ProductSeed, productSchema } from './schema';

const ROOT = new URL('../../', import.meta.url);
const IMAGE_DIR = new URL('src/assets/products/', ROOT);

async function readJson<T>(file: string, parser: z.ZodType<T>): Promise<T> {
	const raw: unknown = JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
	const result = parser.safeParse(raw);
	if (!result.success) throw new Error(`${file} is invalid:\n${z.prettifyError(result.error)}`);
	return result.data;
}

function assertUnique(values: string[], what: string) {
	const seen = new Set<string>();
	for (const value of values) {
		if (seen.has(value)) throw new Error(`Duplicate ${what}: "${value}"`);
		seen.add(value);
	}
}

/** Deterministic demo stock: ~12% sold out, ~18% low (1-12), the rest plentiful. */
function demoStock(key: string): number {
	let hash = 0x811c9dc5;
	for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
	const bucket = hash % 100;
	if (bucket < 12) return 0;
	if (bucket < 30) return 1 + (hash % 12);
	return 40 + ((hash >>> 8) % 460);
}

type Db = NodePgDatabase<typeof schema>;
type OptionTable = PgTable & { id: PgColumn; productId: PgColumn; label: PgColumn };

/** Upserts a product's options for one option type, deletes stale ones, and returns label → id. */
async function syncOptions<T extends Record<string, unknown> & { label: string }>(
	tx: Db,
	table: OptionTable,
	productId: string,
	values: T[] | undefined,
	toRow: (value: T, position: number) => Record<string, unknown>,
): Promise<Map<string, number>> {
	const labels = (values ?? []).map((v) => v.label);
	assertUnique(labels, `option label in ${productId}`);

	await tx
		.delete(table)
		.where(
			labels.length
				? and(eq(table.productId, productId), notInArray(table.label, labels))
				: eq(table.productId, productId),
		);
	if (!values?.length) return new Map();

	const rows = await tx
		.insert(table)
		.values(values.map((value, position) => ({ productId, ...toRow(value, position) })))
		.onConflictDoUpdate({
			target: [table.productId, table.label],
			set: Object.fromEntries(
				Object.keys(toRow(values[0], 0))
					.filter((key) => key !== 'label')
					.map((key) => [key, sql.raw(`excluded.${toSnakeCase(key)}`)]),
			),
		})
		.returning({ id: table.id, label: table.label });

	return new Map(rows.map((row) => [row.label as string, row.id as number]));
}

const toSnakeCase = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

async function syncProduct(tx: Db, product: ProductSeed, position: number) {
	const { id, options } = product;
	const fields = {
		categorySlug: product.category,
		name: product.name,
		description: product.description,
		basePrice: product.basePrice,
		colour: product.colour,
		accent: product.accent,
		featured: product.featured,
		image: product.image ?? null,
		position,
	};
	await tx
		.insert(schema.products)
		.values({ id, ...fields })
		.onConflictDoUpdate({ target: schema.products.id, set: fields });

	const sizes = await syncOptions(tx, schema.productSizes, id, options.size, (o, i) => ({
		label: o.label,
		priceDelta: o.priceDelta,
		position: i,
	}));
	const colours = await syncOptions(tx, schema.productColours, id, options.colour, (o, i) => ({
		label: o.label,
		hex: o.hex,
		position: i,
	}));
	await syncOptions(tx, schema.productPackSizes, id, options.packSize, (o, i) => ({
		label: o.label,
		quantity: o.quantity,
		position: i,
	}));
	const finishes = await syncOptions(tx, schema.productFinishes, id, options.finish, (o, i) => ({
		label: o.label,
		position: i,
	}));

	// Drop variants for option axes the product no longer has (or newly has).
	const { productVariants: v } = schema;
	const axisMismatch = (map: Map<string, number>, column: PgColumn) => (map.size ? isNull(column) : isNotNull(column));
	await tx
		.delete(v)
		.where(
			and(
				eq(v.productId, id),
				or(axisMismatch(sizes, v.sizeId), axisMismatch(colours, v.colourId), axisMismatch(finishes, v.finishId)),
			),
		);

	// Every size × colour × finish combination is a sellable variant. Pack size only changes how many units are used.
	const axis = (map: Map<string, number>) => (map.size ? [...map] : [[null, null] as const]);
	const variants = axis(sizes).flatMap(([size, sizeId]) =>
		axis(colours).flatMap(([colour, colourId]) =>
			axis(finishes).map(([finish, finishId]) => ({
				productId: id,
				sizeId,
				colourId,
				finishId,
				stock: demoStock([id, size, colour, finish].join('|')),
			})),
		),
	);
	await tx.insert(schema.productVariants).values(variants).onConflictDoNothing();
	return variants.length;
}

async function main() {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env and add your Neon connection string.');

	const categories = await readJson('categories.json', z.array(categorySchema));
	const products = await readJson('products.json', z.array(productSchema));

	assertUnique(
		categories.map((c) => c.slug),
		'category slug',
	);
	assertUnique(
		products.map((p) => p.id),
		'product id',
	);
	const categorySlugs = new Set(categories.map((c) => c.slug));
	for (const product of products) {
		if (!categorySlugs.has(product.category)) {
			throw new Error(`Product "${product.id}" has unknown category "${product.category}".`);
		}
		if (product.image && !existsSync(new URL(product.image, IMAGE_DIR))) {
			throw new Error(
				`Product "${product.id}" references image "${product.image}", but it is not in src/assets/products/.`,
			);
		}
	}

	const pool = new pg.Pool({ connectionString: url, max: 1 });
	const db = drizzle(pool, { schema });
	try {
		const variantCount = await db.transaction(async (tx) => {
			for (const [position, category] of categories.entries()) {
				const fields = { name: category.name, description: category.description, position };
				await tx
					.insert(schema.categories)
					.values({ slug: category.slug, ...fields })
					.onConflictDoUpdate({ target: schema.categories.slug, set: fields });
			}

			let count = 0;
			for (const [position, product] of products.entries()) count += await syncProduct(tx, product, position);
			return count;
		});
		console.log(`Seeded ${categories.length} categories, ${products.length} products and ${variantCount} variants.`);
	} finally {
		await pool.end();
	}
}

main().catch((error: unknown) => {
	console.error(error instanceof Error ? error.message : error);
	process.exit(1);
});
