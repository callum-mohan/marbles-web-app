/** Most reviews shown on a product page, after sorting. */
export const REVIEWS_PER_PAGE = 50;
export const MAX_REVIEW_TITLE = 100;
export const MAX_REVIEW_BODY = 2000;

export interface Review {
	id: number;
	authorName: string;
	/** 1 to 5. */
	rating: number;
	title: string | null;
	body: string | null;
	createdAt: Date;
	updatedAt: Date;
	/** Customers who marked the review as helpful. */
	helpfulCount: number;
	/** True when the signed-in customer marked it as helpful. */
	votedByMe: boolean;
}

/** Order of the reviews on a product page: newest first (the default) or most helpful first. */
export type ReviewSort = 'newest' | 'helpful';

/** Reads the `reviewSort` query parameter; anything other than `helpful` means newest first. */
export function parseReviewSort(value: string | null | undefined): ReviewSort {
	return value === 'helpful' ? 'helpful' : 'newest';
}

/** E.g. "1 person found this helpful". Empty when nobody has voted. */
export function helpfulCountLabel(count: number): string {
	if (count <= 0) return '';
	return `${count} ${count === 1 ? 'person' : 'people'} found this helpful`;
}

/** Shown under the list when not every review fits on the page. */
export function reviewsFootnote(sort: ReviewSort, shown: number, total: number): string {
	return `Showing the ${shown} ${sort === 'helpful' ? 'most helpful' : 'most recent'} of ${total} reviews.`;
}

export interface RatingSummary {
	/** Mean rating, 1 to 5. */
	average: number;
	count: number;
}

/** Public name for a review: first name and last initial, e.g. "Callum M.". */
export function reviewAuthorName(fullName: string): string {
	const parts = fullName.trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0) return 'Customer';
	const [first] = parts;
	const last = parts.length > 1 ? parts[parts.length - 1] : '';
	return last ? `${first} ${last[0].toLocaleUpperCase('en-GB')}.` : first;
}

export function formatRating(average: number): string {
	return average.toFixed(1);
}
