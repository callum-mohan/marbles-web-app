import { and, count, desc, eq, sql } from 'drizzle-orm';
import { REVIEWS_PER_PAGE, type Review, type ReviewSort } from '../reviews';
import type { Db } from './client';
import { pgError } from './orders';
import { orderItems, orders, productReviews, reviewVotes } from './schema';

const reviewColumns = {
	id: productReviews.id,
	authorName: productReviews.authorName,
	rating: productReviews.rating,
	title: productReviews.title,
	body: productReviews.body,
	createdAt: productReviews.createdAt,
	updatedAt: productReviews.updatedAt,
};

/** A product's reviews with their helpful counts, from one grouped count of the product's votes. */
function selectReviewsWithCounts(db: Db, productId: string) {
	const votes = db
		.select({ reviewId: reviewVotes.reviewId, helpfulCount: count().as('helpful_count') })
		.from(reviewVotes)
		.innerJoin(productReviews, eq(productReviews.id, reviewVotes.reviewId))
		.where(eq(productReviews.productId, productId))
		.groupBy(reviewVotes.reviewId)
		.as('votes');
	const helpfulCount = sql<number>`coalesce(${votes.helpfulCount}, 0)`.mapWith(Number);
	const query = db
		.select({ ...reviewColumns, helpfulCount })
		.from(productReviews)
		.leftJoin(votes, eq(votes.reviewId, productReviews.id));
	return { query, helpfulCount };
}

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

/**
 * The first page of a product's reviews in the chosen order, plus the signed-in customer's own review, their helpful
 * votes and whether they may write a review.
 */
export async function getProductReviews(
	db: Db,
	productId: string,
	userId: string | null,
	sort: ReviewSort = 'newest',
): Promise<ProductReviews> {
	const page = selectReviewsWithCounts(db, productId);
	const own = selectReviewsWithCounts(db, productId);
	const newestFirst = [desc(productReviews.createdAt), desc(productReviews.id)];
	const [reviews, counts, ownRows, eligibility, myVotes] = await db.batch([
		page.query
			.where(eq(productReviews.productId, productId))
			.orderBy(...(sort === 'helpful' ? [desc(page.helpfulCount), ...newestFirst] : newestFirst))
			.limit(REVIEWS_PER_PAGE),
		db
			.select({ rating: productReviews.rating, count: count() })
			.from(productReviews)
			.where(eq(productReviews.productId, productId))
			.groupBy(productReviews.rating),
		own.query.where(
			and(eq(productReviews.productId, productId), userId ? eq(productReviews.userId, userId) : sql`false`),
		),
		db.execute<{ bought: boolean }>(sql`select ${userId ? hasBought(userId, productId) : sql`false`} as bought`),
		db
			.select({ reviewId: reviewVotes.reviewId })
			.from(reviewVotes)
			.innerJoin(productReviews, eq(productReviews.id, reviewVotes.reviewId))
			.where(and(eq(productReviews.productId, productId), userId ? eq(reviewVotes.userId, userId) : sql`false`)),
	]);

	const voted = new Set(myVotes.map((row) => row.reviewId));
	const withVote = <T extends { id: number }>(review: T) => ({ ...review, votedByMe: voted.has(review.id) });
	const distribution: ProductReviews['distribution'] = [0, 0, 0, 0, 0];
	for (const row of counts) distribution[row.rating - 1] = row.count;
	return {
		reviews: reviews.map(withVote),
		distribution,
		own: ownRows[0] ? withVote(ownRows[0]) : null,
		canReview: eligibility.rows[0]?.bought === true,
	};
}

export class ReviewError extends Error {
	constructor(
		readonly reason: 'not-bought' | 'not-found' | 'own-review',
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

/**
 * Marks a review as helpful (`helpful: true`) or takes the vote back (`false`). Both are safe to repeat: the form sends
 * the state it wants, and a customer has at most one vote per review. The own-review check runs in the insert itself.
 */
export async function setReviewVote(
	db: Db,
	vote: { userId: string; productId: string; reviewId: number; helpful: boolean },
): Promise<void> {
	if (!vote.helpful) {
		await db
			.delete(reviewVotes)
			.where(and(eq(reviewVotes.reviewId, vote.reviewId), eq(reviewVotes.userId, vote.userId)));
		return;
	}

	let inserted: { review_id: number }[];
	try {
		const result = await db.execute<{ review_id: number }>(sql`
			insert into ${reviewVotes} (review_id, user_id)
			select id, ${vote.userId}::uuid from ${productReviews}
			where id = ${vote.reviewId} and product_id = ${vote.productId} and user_id <> ${vote.userId}::uuid
			on conflict do nothing
			returning review_id
		`);
		inserted = result.rows;
	} catch (error) {
		if (pgError(error).code === '23503') throw new ReviewError('not-found', 'That review is no longer available.');
		throw error;
	}
	if (inserted.length > 0) return;

	// Nothing inserted: the customer already voted (fine), or the review is theirs or has gone.
	const [review] = await db
		.select({ userId: productReviews.userId })
		.from(productReviews)
		.where(and(eq(productReviews.id, vote.reviewId), eq(productReviews.productId, vote.productId)));
	if (!review) throw new ReviewError('not-found', 'That review is no longer available.');
	if (review.userId === vote.userId) throw new ReviewError('own-review', 'You can’t vote on your own review.');
}
