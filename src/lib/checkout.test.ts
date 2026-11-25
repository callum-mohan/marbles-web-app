import { describe, expect, it } from 'vitest';
import { DELIVERY_FEE, deliveryCharge, FREE_DELIVERY_THRESHOLD, normalisePostcode } from './checkout';

describe('deliveryCharge', () => {
	it('charges below the threshold and is free from it', () => {
		expect(deliveryCharge(FREE_DELIVERY_THRESHOLD - 1)).toBe(DELIVERY_FEE);
		expect(deliveryCharge(FREE_DELIVERY_THRESHOLD)).toBe(0);
	});
});

describe('normalisePostcode', () => {
	it.each([
		['sw1a1aa', 'SW1A 1AA'],
		[' bt1  5gs ', 'BT1 5GS'],
		['M1 1AE', 'M1 1AE'],
	])('%j → %j', (value, expected) => {
		expect(normalisePostcode(value)).toBe(expected);
	});

	it.each(['', '12345', 'SW1A 1A'])('rejects %j', (value) => {
		expect(normalisePostcode(value)).toBeNull();
	});
});
