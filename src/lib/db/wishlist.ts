import { and, asc, eq } from 'drizzle-orm';
import type { Db } from './client';
import { pgError } from './orders';
import { wishlistItems } from './schema';

export class WishlistError extends Error {}

/** Product ids on the customer's wishlist, oldest first. */
export async function getWishlist(db: Db, userId: string): Promise<string[]> {
	const rows = await db
		.select({ productId: wishlistItems.productId })
		.from(wishlistItems)
		.where(eq(wishlistItems.userId, userId))
		.orderBy(asc(wishlistItems.createdAt), asc(wishlistItems.productId));
	return rows.map((row) => row.productId);
}

/** Saves the product. Saving it twice is harmless. */
export async function addToWishlist(db: Db, userId: string, productId: string): Promise<string[]> {
	try {
		await db.insert(wishlistItems).values({ userId, productId }).onConflictDoNothing();
	} catch (error) {
		if (pgError(error).code === '23503') throw new WishlistError('That product is no longer available.');
		throw error;
	}
	return getWishlist(db, userId);
}

export async function removeFromWishlist(db: Db, userId: string, productId: string): Promise<string[]> {
	await db.delete(wishlistItems).where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, productId)));
	return getWishlist(db, userId);
}
