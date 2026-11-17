import { z } from 'astro/zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a 6-digit hex colour, e.g. #1e6fd9');
const label = z.string().min(1);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Expected a lowercase URL slug, e.g. classic-cats-eye');

export const categorySchema = z.object({
	slug,
	name: z.string().min(1),
	description: z.string().min(1),
});

/** All prices are integer pence to avoid floating-point rounding errors. */
export const productSchema = z.object({
	id: slug,
	name: z.string().min(1),
	category: slug,
	description: z.string().min(1),
	basePrice: z.number().int().positive(),
	/** Placeholder marble colours, used when there is no image or colour option. */
	colour: hex,
	accent: hex,
	featured: z.boolean().default(false),
	/** File name inside src/assets/products/, e.g. "classic-cats-eye.jpg". */
	image: z.string().min(1).optional(),
	/** The first value of each option is the default selection. */
	options: z
		.object({
			size: z
				.array(z.object({ label, priceDelta: z.number().int().nonnegative().default(0) }))
				.min(1)
				.optional(),
			colour: z
				.array(z.object({ label, hex }))
				.min(1)
				.optional(),
			packSize: z
				.array(z.object({ label, quantity: z.number().int().positive() }))
				.min(1)
				.optional(),
			finish: z
				.array(z.object({ label }))
				.min(1)
				.optional(),
		})
		.default({}),
});

export type CategorySeed = z.infer<typeof categorySchema>;
export type ProductSeed = z.infer<typeof productSchema>;
