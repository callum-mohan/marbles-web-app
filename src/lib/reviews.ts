/** Most reviews shown on a product page, most helpful first. */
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
	/** Number of customers who marked the review as helpful. */
	helpfulCount: number;
	/** True when the signed-in customer has marked it as helpful. */
	votedHelpful: boolean;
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

/** E.g. "3 people found this helpful", or null when nobody has voted. */
export function helpfulLabel(count: number): string | null {
	if (count <= 0) return null;
	return `${count} ${count === 1 ? 'person' : 'people'} found this helpful`;
}
