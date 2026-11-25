import { describe, expect, it } from 'vitest';
import { loginUrl, safeRedirect } from './redirect';

describe('safeRedirect', () => {
	it('allows same-site paths', () => {
		expect(safeRedirect('/products/aggie?x=1#reviews')).toBe('/products/aggie?x=1#reviews');
	});

	it.each(['https://evil.example', '//evil.example', '/\\evil.example', 'products', '', null, undefined])(
		'falls back for %s',
		(value) => {
			expect(safeRedirect(value, '/account')).toBe('/account');
		},
	);
});

describe('loginUrl', () => {
	it('encodes the return path', () => {
		expect(loginUrl('/products/aggie#reviews')).toBe('/login?redirectTo=%2Fproducts%2Faggie%23reviews');
	});
});
