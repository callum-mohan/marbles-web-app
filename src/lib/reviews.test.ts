import { describe, expect, it } from 'vitest';
import { helpfulCountText, reviewAuthorName } from './reviews';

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

describe('helpfulCountText', () => {
	it('is hidden until someone votes', () => {
		expect(helpfulCountText(0)).toBeNull();
	});

	it.each([
		[1, '1 person found this helpful'],
		[2, '2 people found this helpful'],
	])('%i → %j', (count, expected) => {
		expect(helpfulCountText(count)).toBe(expected);
	});
});
