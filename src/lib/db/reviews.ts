import { and, count, desc, eq, sql } from 'drizzle-orm';
import { REVIEWS_PER_PAGE, type Review } from '../reviews';
import type { Db } from './client';
import { pgError } from './orders';
import { orderItems, orders, productReviews } from './schema';

const reviewColumns = {
	id: productReviews.id,
	authorName: productReviews.authorName,
	rating: productReviews.rating,
	title: productReviews.title,
	body: productReviews.body,
	createdAt: productReviews.createdAt,
	updatedAt: productReviews.updatedAt,
};

/** Paid (or since sent) orders count as a purchase. */
const hasBought = (userId: string, productId: string) => sql`exists (
	select 1 from ${orderItems} oi join ${orders} o on o.id = oi.order_id
	where o.user_id = ${userId} and o.status in ('paid', 'fulfilled') and oi.product_id = ${productId}
)`;

export interface ProductReviews {
	reviews: Review[];
	/** Number of reviews for each rating; index 0 is one star. */
	distribution: [number, number, number, number, number];
	/** The signed-in customer's own review, if any. */
	own: Review | null;
	/** True when the signed-in customer has bought the product, so may review it. */
	canReview: boolean;
}

/** Recent reviews for a product, plus the signed-in customer's own review and whether they may write one. */
export async function getProductReviews(db: Db, productId: string, userId: string | null): Promise<ProductReviews> {
	const [reviews, counts, ownRows, eligibility] = await db.batch([
		db
			.select(reviewColumns)
			.from(productReviews)
			.where(eq(productReviews.productId, productId))
			.orderBy(desc(productReviews.createdAt), desc(productReviews.id))
			.limit(REVIEWS_PER_PAGE),
		db
			.select({ rating: productReviews.rating, count: count() })
			.from(productReviews)
			.where(eq(productReviews.productId, productId))
			.groupBy(productReviews.rating),
		db
			.select(reviewColumns)
			.from(productReviews)
			.where(and(eq(productReviews.productId, productId), userId ? eq(productReviews.userId, userId) : sql`false`)),
		db.execute<{ bought: boolean }>(sql`select ${userId ? hasBought(userId, productId) : sql`false`} as bought`),
	]);

	const distribution: ProductReviews['distribution'] = [0, 0, 0, 0, 0];
	for (const row of counts) distribution[row.rating - 1] = row.count;
	return {
		reviews,
		distribution,
		own: ownRows[0] ?? null,
		canReview: eligibility.rows[0]?.bought === true,
	};
}

export class ReviewError extends Error {
	constructor(
		readonly reason: 'not-bought' | 'not-found',
		message: string,
	) {
		super(message);
	}
}

/**
 * Creates or replaces the customer's review of a product. The purchase check runs in the same statement,
 * so only customers with a paid order for the product can review it.
 */
export async function saveReview(
	db: Db,
	review: {
		userId: string;
		productId: string;
		authorName: string;
		rating: number;
		title: string | null;
		body: string | null;
	},
): Promise<void> {
	let saved: { id: number }[];
	try {
		const result = await db.execute<{ id: number }>(sql`
			insert into ${productReviews} (product_id, user_id, author_name, rating, title, body)
			select ${review.productId}, ${review.userId}::uuid, ${review.authorName}, ${review.rating}, ${review.title},
				${review.body}
			where ${hasBought(review.userId, review.productId)}
			on conflict (product_id, user_id) do update set
				author_name = excluded.author_name,
				rating = excluded.rating,
				title = excluded.title,
				body = excluded.body,
				updated_at = now()
			returning id
		`);
		saved = result.rows;
	} catch (error) {
		if (pgError(error).code === '23503') throw new ReviewError('not-found', 'That product is no longer available.');
		throw error;
	}
	if (saved.length === 0) {
		throw new ReviewError('not-bought', 'Only customers who have bought this product can review it.');
	}
}

export async function deleteReview(db: Db, userId: string, productId: string): Promise<void> {
	await db
		.delete(productReviews)
		.where(and(eq(productReviews.userId, userId), eq(productReviews.productId, productId)));
}
