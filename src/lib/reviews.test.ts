import { describe, expect, it } from 'vitest';
import { helpfulCountLabel, parseReviewSort, reviewAuthorName, reviewsFootnote } from './reviews';

describe('parseReviewSort', () => {
	it.each([
		['helpful', 'helpful'],
		['newest', 'newest'],
		[null, 'newest'],
		[undefined, 'newest'],
		['', 'newest'],
		['HELPFUL', 'newest'],
		['rating', 'newest'],
	])('%j → %j', (value, expected) => {
		expect(parseReviewSort(value)).toBe(expected);
	});
});

describe('helpfulCountLabel', () => {
	it.each([
		[0, ''],
		[1, '1 person found this helpful'],
		[2, '2 people found this helpful'],
		[51, '51 people found this helpful'],
	])('%j → %j', (count, expected) => {
		expect(helpfulCountLabel(count)).toBe(expected);
	});
});

describe('reviewsFootnote', () => {
	it('matches the sort', () => {
		expect(reviewsFootnote('helpful', 50, 73)).toBe('Showing the 50 most helpful of 73 reviews.');
		expect(reviewsFootnote('newest', 50, 73)).toBe('Showing the 50 most recent of 73 reviews.');
	});
});

describe('reviewAuthorName', () => {
	it.each([
		['Callum Mohan', 'Callum M.'],
		['  ada   king lovelace ', 'ada L.'],
		['Cher', 'Cher'],
		['   ', 'Customer'],
	])('%j → %j', (fullName, expected) => {
		expect(reviewAuthorName(fullName)).toBe(expected);
	});
});
