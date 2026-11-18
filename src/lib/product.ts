import type { RatingSummary } from './reviews';

export const OPTION_KEYS = ['size', 'colour', 'packSize', 'finish'] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

/** Options that identify a stocked variant. Pack size only multiplies the units used. */
export const VARIANT_KEYS = ['size', 'colour', 'finish'] as const;

export const OPTION_LABELS: Record<OptionKey, string> = {
	size: 'Size',
	colour: 'Colour',
	packSize: 'Pack size',
	finish: 'Finish',
};

/** Most packs of one option combination allowed in a single cart line. */
export const MAX_QUANTITY = 99;
/** Show "Only N left" when this many packs or fewer are available. */
export const LOW_STOCK_THRESHOLD = 5;

/** Selected option label for each option the product offers. */
export type Selection = Partial<Record<OptionKey, string>>;

export interface Category {
	slug: string;
	name: string;
	description: string;
}

export interface ProductOptions {
	size?: { label: string; priceDelta: number }[];
	colour?: { label: string; hex: string }[];
	packSize?: { label: string; quantity: number }[];
	finish?: { label: string }[];
}

export interface Variant {
	size?: string;
	colour?: string;
	finish?: string;
	/** Single marbles in stock. */
	stock: number;
}

/** Serialisable product shape shared by Astro pages, React islands and the server. */
export interface Product {
	/** URL slug. */
	id: string;
	name: string;
	category: string;
	categoryName: string;
	description: string;
	/** Integer pence. */
	basePrice: number;
	/** Placeholder marble colours, used when there is no image or colour option. */
	colour: string;
	accent: string;
	featured: boolean;
	/** Optimised image URL, if the product has a real image. */
	imageSrc?: string;
	/** Customer reviews, or null when there are none yet. */
	rating: RatingSummary | null;
	/** The first value of each option is the default selection. */
	options: ProductOptions;
	variants: Variant[];
}

export interface CartItem {
	productId: string;
	selection: Selection;
	/** Number of packs (or single marbles when the product has no pack sizes). */
	quantity: number;
}

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

export function formatPrice(pence: number): string {
	return gbp.format(pence / 100);
}

export function productUrl(product: Pick<Product, 'id'>): string {
	return `/products/${product.id}`;
}

export function defaultSelection(product: Product): Selection {
	const selection: Selection = {};
	for (const key of OPTION_KEYS) {
		const first = product.options[key]?.[0];
		if (first) selection[key] = first.label;
	}
	return selection;
}

/** True when the selection picks exactly one existing value for every option the product offers. */
export function isValidSelection(product: Product, selection: Selection): boolean {
	return OPTION_KEYS.every((key) => {
		const values = product.options[key];
		const picked = selection[key];
		if (!values) return picked === undefined;
		return values.some((v) => v.label === picked);
	});
}

export function unitPrice(product: Product, selection: Selection): number {
	const size = product.options.size?.find((o) => o.label === selection.size);
	return (product.basePrice + (size?.priceDelta ?? 0)) * packQuantity(product, selection);
}

export function priceRange(product: Product): { min: number; max: number } {
	const deltas = product.options.size?.map((o) => o.priceDelta) ?? [0];
	const quantities = product.options.packSize?.map((o) => o.quantity) ?? [1];
	return {
		min: (product.basePrice + Math.min(...deltas)) * Math.min(...quantities),
		max: (product.basePrice + Math.max(...deltas)) * Math.max(...quantities),
	};
}

export function marbleColours(product: Product, selection: Selection = {}): { colour: string; accent: string } {
	const option = product.options.colour?.find((o) => o.label === selection.colour);
	return { colour: option?.hex ?? product.colour, accent: product.accent };
}

/** Stable identifier for a product + option combination (one cart line each). */
export function selectionKey(productId: string, selection: Selection): string {
	return [productId, ...OPTION_KEYS.map((key) => selection[key] ?? '')].join('|');
}

export function cartItemKey(item: Pick<CartItem, 'productId' | 'selection'>): string {
	return selectionKey(item.productId, item.selection);
}

/** Identifies the stocked variant a selection draws from (ignores pack size). */
export function variantKey(productId: string, selection: Selection): string {
	return [productId, ...VARIANT_KEYS.map((key) => selection[key] ?? '')].join('|');
}

export function describeSelection(selection: Selection): string[] {
	return OPTION_KEYS.filter((key) => selection[key]).map((key) => `${OPTION_LABELS[key]}: ${selection[key]}`);
}

/** Single marbles per pack for the selection (1 when the product has no pack sizes). */
export function packQuantity(product: Product, selection: Selection): number {
	return product.options.packSize?.find((o) => o.label === selection.packSize)?.quantity ?? 1;
}

/** Single marbles in stock for the selected size/colour/finish (0 if the combination isn't sold). */
export function variantStock(product: Product, selection: Selection): number {
	const variant = product.variants.find((v) => VARIANT_KEYS.every((key) => v[key] === selection[key]));
	return variant?.stock ?? 0;
}

/**
 * Single marbles of the selection's variant already used by cart lines,
 * excluding the line for this exact selection (so it can be replaced).
 */
export function unitsInOtherLines(product: Product, selection: Selection, items: CartItem[]): number {
	const variant = variantKey(product.id, selection);
	const line = selectionKey(product.id, selection);
	return items
		.filter((item) => variantKey(item.productId, item.selection) === variant && cartItemKey(item) !== line)
		.reduce((units, item) => units + item.quantity * packQuantity(product, item.selection), 0);
}

/** Most packs of the selection one cart line may hold, given stock and other lines for the same variant. */
export function maxPacks(product: Product, selection: Selection, items: CartItem[] = []): number {
	const available = variantStock(product, selection) - unitsInOtherLines(product, selection, items);
	return Math.max(0, Math.min(MAX_QUANTITY, Math.floor(available / packQuantity(product, selection))));
}
