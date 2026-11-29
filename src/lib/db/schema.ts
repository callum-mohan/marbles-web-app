import { sql } from 'drizzle-orm';
import {
	boolean,
	check,
	foreignKey,
	index,
	integer,
	jsonb,
	pgEnum,
	pgSchema,
	pgTable,
	primaryKey,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
	timestamp('updated_at', { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date());
const id = () => integer('id').primaryKey().generatedAlwaysAsIdentity();
const position = () => integer('position').notNull().default(0);
const hexCheck = (name: string, column: string) => check(name, sql.raw(`${column} ~ '^#[0-9a-fA-F]{6}$'`));

export const categories = pgTable('categories', {
	slug: text('slug').primaryKey(),
	name: text('name').notNull(),
	description: text('description').notNull(),
	position: position(),
});

export const products = pgTable(
	'products',
	{
		/** URL slug. */
		id: text('id').primaryKey(),
		categorySlug: text('category_slug')
			.notNull()
			.references(() => categories.slug, { onUpdate: 'cascade', onDelete: 'restrict' }),
		name: text('name').notNull(),
		description: text('description').notNull(),
		/** Integer pence. */
		basePrice: integer('base_price').notNull(),
		colour: text('colour').notNull(),
		accent: text('accent').notNull(),
		featured: boolean('featured').notNull().default(false),
		/** File name inside src/assets/products/. */
		image: text('image'),
		position: position(),
		createdAt: createdAt(),
		updatedAt: updatedAt(),
	},
	(t) => [
		index('products_category_slug_idx').on(t.categorySlug),
		check('products_base_price_positive', sql`${t.basePrice} > 0`),
		hexCheck('products_colour_hex', 'colour'),
		hexCheck('products_accent_hex', 'accent'),
	],
);

// Each option table has unique(product_id, id) so variants can reference an option of the *same* product.
export const productSizes = pgTable(
	'product_sizes',
	{
		id: id(),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		label: text('label').notNull(),
		/** Integer pence added to the product's base price. */
		priceDelta: integer('price_delta').notNull().default(0),
		position: position(),
	},
	(t) => [
		unique('product_sizes_product_label_key').on(t.productId, t.label),
		unique('product_sizes_product_id_key').on(t.productId, t.id),
		check('product_sizes_price_delta_nonnegative', sql`${t.priceDelta} >= 0`),
	],
);

export const productColours = pgTable(
	'product_colours',
	{
		id: id(),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		label: text('label').notNull(),
		hex: text('hex').notNull(),
		position: position(),
	},
	(t) => [
		unique('product_colours_product_label_key').on(t.productId, t.label),
		unique('product_colours_product_id_key').on(t.productId, t.id),
		hexCheck('product_colours_hex', 'hex'),
	],
);

export const productPackSizes = pgTable(
	'product_pack_sizes',
	{
		id: id(),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		label: text('label').notNull(),
		/** Number of single marbles in the pack; multiplies price and stock usage. */
		quantity: integer('quantity').notNull(),
		position: position(),
	},
	(t) => [
		unique('product_pack_sizes_product_label_key').on(t.productId, t.label),
		check('product_pack_sizes_quantity_positive', sql`${t.quantity} > 0`),
	],
);

export const productFinishes = pgTable(
	'product_finishes',
	{
		id: id(),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		label: text('label').notNull(),
		position: position(),
	},
	(t) => [
		unique('product_finishes_product_label_key').on(t.productId, t.label),
		unique('product_finishes_product_id_key').on(t.productId, t.id),
	],
);

/** A sellable size × colour × finish combination. Stock is counted in single marbles. */
export const productVariants = pgTable(
	'product_variants',
	{
		id: id(),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		sizeId: integer('size_id'),
		colourId: integer('colour_id'),
		finishId: integer('finish_id'),
		stock: integer('stock').notNull().default(0),
	},
	(t) => [
		unique('product_variants_options_key').on(t.productId, t.sizeId, t.colourId, t.finishId).nullsNotDistinct(),
		foreignKey({
			name: 'product_variants_size_fk',
			columns: [t.productId, t.sizeId],
			foreignColumns: [productSizes.productId, productSizes.id],
		}).onDelete('cascade'),
		foreignKey({
			name: 'product_variants_colour_fk',
			columns: [t.productId, t.colourId],
			foreignColumns: [productColours.productId, productColours.id],
		}).onDelete('cascade'),
		foreignKey({
			name: 'product_variants_finish_fk',
			columns: [t.productId, t.finishId],
			foreignColumns: [productFinishes.productId, productFinishes.id],
		}).onDelete('cascade'),
		check('product_variants_stock_nonnegative', sql`${t.stock} >= 0`),
	],
);

/**
 * Users are managed by Neon Auth (Managed Better Auth) in the neon_auth schema. Only the id is declared,
 * so other tables can reference it; drizzle-kit leaves the schema alone (see schemaFilter in drizzle.config.ts).
 */
export const authUsers = pgSchema('neon_auth').table('user', {
	id: uuid('id').primaryKey(),
});

/** Each signed-in user has one cart. Carts without a user are legacy anonymous carts, merged on sign-in. */
export const carts = pgTable('carts', {
	id: uuid('id').primaryKey().defaultRandom(),
	userId: uuid('user_id')
		.unique('carts_user_id_key')
		.references(() => authUsers.id, { onDelete: 'cascade' }),
	createdAt: createdAt(),
	updatedAt: updatedAt(),
});

export const cartItems = pgTable(
	'cart_items',
	{
		id: id(),
		cartId: uuid('cart_id')
			.notNull()
			.references(() => carts.id, { onDelete: 'cascade' }),
		variantId: integer('variant_id')
			.notNull()
			.references(() => productVariants.id, { onDelete: 'cascade' }),
		packSizeId: integer('pack_size_id').references(() => productPackSizes.id, { onDelete: 'cascade' }),
		quantity: integer('quantity').notNull(),
		createdAt: createdAt(),
	},
	(t) => [
		unique('cart_items_line_key').on(t.cartId, t.variantId, t.packSizeId).nullsNotDistinct(),
		index('cart_items_variant_id_idx').on(t.variantId),
		index('cart_items_pack_size_id_idx').on(t.packSizeId),
		check('cart_items_quantity_range', sql`${t.quantity} between 1 and 99`),
	],
);

export const orderStatus = pgEnum('order_status', ['pending', 'paid', 'fulfilled', 'cancelled']);

/**
 * Created as `pending` when checkout starts, which reserves its stock. Becomes `paid` once Stripe confirms payment,
 * or `cancelled` (stock released) if the Stripe Checkout Session expires or is abandoned.
 */
export const orders = pgTable(
	'orders',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Kept (as null) if the customer's account is deleted. */
		userId: uuid('user_id').references(() => authUsers.id, { onDelete: 'set null' }),
		status: orderStatus('status').notNull().default('pending'),
		email: text('email').notNull(),
		/** Delivery recipient. */
		customerName: text('customer_name').notNull(),
		addressLine1: text('address_line1').notNull(),
		addressLine2: text('address_line2'),
		town: text('town').notNull(),
		/** UK postcode, normalised (e.g. "SW1A 1AA"). */
		postcode: text('postcode').notNull(),
		/** Integer pence. */
		subtotal: integer('subtotal').notNull(),
		/** Integer pence. */
		delivery: integer('delivery').notNull(),
		/** Integer pence: subtotal + delivery. */
		total: integer('total').notNull(),
		currency: text('currency').notNull().default('GBP'),
		stripeCheckoutSessionId: text('stripe_checkout_session_id').unique('orders_stripe_checkout_session_id_key'),
		paidAt: timestamp('paid_at', { withTimezone: true }),
		createdAt: createdAt(),
		updatedAt: updatedAt(),
	},
	(t) => [
		index('orders_user_id_idx').on(t.userId),
		check('orders_subtotal_nonnegative', sql`${t.subtotal} >= 0`),
		check('orders_delivery_nonnegative', sql`${t.delivery} >= 0`),
		check('orders_total_sum', sql`${t.total} = ${t.subtotal} + ${t.delivery}`),
	],
);

/** Product details are snapshotted so orders stay accurate if the catalogue changes. */
export const orderItems = pgTable(
	'order_items',
	{
		id: id(),
		orderId: uuid('order_id')
			.notNull()
			.references(() => orders.id, { onDelete: 'cascade' }),
		variantId: integer('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
		packSizeId: integer('pack_size_id').references(() => productPackSizes.id, { onDelete: 'set null' }),
		productId: text('product_id').notNull(),
		productName: text('product_name').notNull(),
		/** Option labels at the time of purchase, e.g. { "size": "22mm" }. */
		selection: jsonb('selection').$type<Record<string, string>>().notNull().default({}),
		/** Integer pence per pack. */
		unitPrice: integer('unit_price').notNull(),
		quantity: integer('quantity').notNull(),
		/** Single marbles per pack at the time of purchase, so cancelling returns the exact units to stock. */
		packQuantity: integer('pack_quantity').notNull().default(1),
	},
	(t) => [
		index('order_items_order_id_idx').on(t.orderId),
		index('order_items_variant_id_idx').on(t.variantId),
		index('order_items_pack_size_id_idx').on(t.packSizeId),
		check('order_items_unit_price_nonnegative', sql`${t.unitPrice} >= 0`),
		check('order_items_quantity_positive', sql`${t.quantity} > 0`),
		check('order_items_pack_quantity_positive', sql`${t.packQuantity} > 0`),
	],
);

/**
 * @deprecated Replaced by `addresses` (its rows were copied there as each customer's default). Kept only so the
 * Worker deployed before that migration keeps working until the new one goes live; drop it in a later migration.
 */
export const savedAddresses = pgTable('saved_addresses', {
	userId: uuid('user_id')
		.primaryKey()
		.references(() => authUsers.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	addressLine1: text('address_line1').notNull(),
	addressLine2: text('address_line2'),
	town: text('town').notNull(),
	postcode: text('postcode').notNull(),
	updatedAt: updatedAt(),
});

/** A customer's address book. At most one address per customer is the default, which checkout preselects. */
export const addresses = pgTable(
	'addresses',
	{
		id: id(),
		userId: uuid('user_id')
			.notNull()
			.references(() => authUsers.id, { onDelete: 'cascade' }),
		/** Recipient. */
		name: text('name').notNull(),
		addressLine1: text('address_line1').notNull(),
		addressLine2: text('address_line2'),
		town: text('town').notNull(),
		/** UK postcode, normalised (e.g. "SW1A 1AA"). */
		postcode: text('postcode').notNull(),
		isDefault: boolean('is_default').notNull().default(false),
		createdAt: createdAt(),
		updatedAt: updatedAt(),
	},
	(t) => [
		index('addresses_user_id_idx').on(t.userId),
		uniqueIndex('addresses_one_default_per_user').on(t.userId).where(sql`${t.isDefault}`),
	],
);

/** Products a customer has saved for later. */
export const wishlistItems = pgTable(
	'wishlist_items',
	{
		userId: uuid('user_id')
			.notNull()
			.references(() => authUsers.id, { onDelete: 'cascade' }),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		createdAt: createdAt(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.productId] }), index('wishlist_items_product_id_idx').on(t.productId)],
);

/** One review per customer per product, only from customers with a paid order for it. */
export const productReviews = pgTable(
	'product_reviews',
	{
		id: id(),
		productId: text('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => authUsers.id, { onDelete: 'cascade' }),
		/** Shown publicly, e.g. "Callum M." (first name and last initial when the review was written). */
		authorName: text('author_name').notNull(),
		rating: integer('rating').notNull(),
		title: text('title'),
		body: text('body'),
		createdAt: createdAt(),
		updatedAt: updatedAt(),
	},
	(t) => [
		unique('product_reviews_product_user_key').on(t.productId, t.userId),
		index('product_reviews_user_id_idx').on(t.userId),
		check('product_reviews_rating_range', sql`${t.rating} between 1 and 5`),
	],
);

/** "Helpful" votes on reviews: at most one per customer per review, never on their own review. */
export const reviewHelpfulVotes = pgTable(
	'review_helpful_votes',
	{
		reviewId: integer('review_id')
			.notNull()
			.references(() => productReviews.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => authUsers.id, { onDelete: 'cascade' }),
		createdAt: createdAt(),
	},
	(t) => [primaryKey({ columns: [t.reviewId, t.userId] }), index('review_helpful_votes_user_id_idx').on(t.userId)],
);
