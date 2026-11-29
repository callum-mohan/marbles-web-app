import { describe, expect, it } from 'vitest';
import { helpfulLabel, reviewAuthorName } from './reviews';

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

describe('helpfulLabel', () => {
	it.each([
		[0, null],
		[1, '1 person found this helpful'],
		[3, '3 people found this helpful'],
	])('%j → %j', (count, expected) => {
		expect(helpfulLabel(count)).toBe(expected);
	});
});
