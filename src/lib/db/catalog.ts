import { asc, avg, count } from 'drizzle-orm';
import type { Category, Product, ProductOptions, Variant } from '../product';
import { getDb } from './client';
import {
	categories,
	productColours,
	productFinishes,
	productPackSizes,
	productReviews,
	productSizes,
	products,
	productVariants,
} from './schema';

export interface Catalog {
	categories: Category[];
	products: Product[];
}

/** Product images are pre-converted to WebP by the product-images integration (see astro.config.mjs). */
function imageUrl(filename: string | null): string | undefined {
	return filename ? `/product-images/${filename.replace(/\.[^.]+$/, '')}.webp` : undefined;
}

function groupBy<T extends { productId: string }>(rows: T[]): Map<string, T[]> {
	const groups = new Map<string, T[]>();
	for (const row of rows) groups.set(row.productId, [...(groups.get(row.productId) ?? []), row]);
	return groups;
}

/** Loads the whole catalogue (small) in one round trip. */
export async function loadCatalog(): Promise<Catalog> {
	const db = getDb();
	const [categoryRows, productRows, sizeRows, colourRows, packRows, finishRows, variantRows, ratingRows] =
		await db.batch([
			db.select().from(categories).orderBy(asc(categories.position), asc(categories.name)),
			db.select().from(products).orderBy(asc(products.position), asc(products.name)),
			db.select().from(productSizes).orderBy(asc(productSizes.position), asc(productSizes.id)),
			db.select().from(productColours).orderBy(asc(productColours.position), asc(productColours.id)),
			db.select().from(productPackSizes).orderBy(asc(productPackSizes.position), asc(productPackSizes.id)),
			db.select().from(productFinishes).orderBy(asc(productFinishes.position), asc(productFinishes.id)),
			db.select().from(productVariants),
			db
				.select({ productId: productReviews.productId, average: avg(productReviews.rating), count: count() })
				.from(productReviews)
				.groupBy(productReviews.productId),
		]);

	const sizes = groupBy(sizeRows);
	const colours = groupBy(colourRows);
	const packs = groupBy(packRows);
	const finishes = groupBy(finishRows);
	const variants = groupBy(variantRows);
	const labelById = <T extends { id: number; label: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r.label]));
	const sizeLabels = labelById(sizeRows);
	const colourLabels = labelById(colourRows);
	const finishLabels = labelById(finishRows);
	const categoryNames = new Map(categoryRows.map((c) => [c.slug, c.name]));
	const ratings = new Map(ratingRows.map((r) => [r.productId, { average: Number(r.average), count: r.count }]));

	return {
		categories: categoryRows.map(({ slug, name, description }) => ({ slug, name, description })),
		products: productRows.map((row): Product => {
			const options: ProductOptions = {};
			const productSizes = sizes.get(row.id);
			const productColours = colours.get(row.id);
			const productPacks = packs.get(row.id);
			const productFinishes = finishes.get(row.id);
			if (productSizes) options.size = productSizes.map(({ label, priceDelta }) => ({ label, priceDelta }));
			if (productColours) options.colour = productColours.map(({ label, hex }) => ({ label, hex }));
			if (productPacks) options.packSize = productPacks.map(({ label, quantity }) => ({ label, quantity }));
			if (productFinishes) options.finish = productFinishes.map(({ label }) => ({ label }));

			return {
				id: row.id,
				name: row.name,
				category: row.categorySlug,
				categoryName: categoryNames.get(row.categorySlug) ?? row.categorySlug,
				description: row.description,
				basePrice: row.basePrice,
				colour: row.colour,
				accent: row.accent,
				featured: row.featured,
				imageSrc: imageUrl(row.image),
				rating: ratings.get(row.id) ?? null,
				options,
				variants: (variants.get(row.id) ?? []).map((v): Variant => {
					const variant: Variant = { stock: v.stock };
					if (v.sizeId !== null) variant.size = sizeLabels.get(v.sizeId);
					if (v.colourId !== null) variant.colour = colourLabels.get(v.colourId);
					if (v.finishId !== null) variant.finish = finishLabels.get(v.finishId);
					return variant;
				}),
			};
		}),
	};
}
