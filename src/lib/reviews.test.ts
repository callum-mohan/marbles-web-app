import { describe, expect, it } from 'vitest';
import { reviewAuthorName } from './reviews';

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
