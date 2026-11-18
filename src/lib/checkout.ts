/** Integer pence. */
export const DELIVERY_FEE = 395;
/** Orders with a subtotal of at least this many pence get free delivery. */
export const FREE_DELIVERY_THRESHOLD = 4000;

/** Delivery charge in pence for a cart subtotal. */
export function deliveryCharge(subtotal: number): number {
	return subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
}

const UK_POSTCODE = /^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/;

/** Returns the postcode in its usual form ("sw1a1aa" → "SW1A 1AA"), or null if it isn't a valid UK postcode. */
export function normalisePostcode(value: string): string | null {
	const compact = value.replace(/\s+/g, '').toUpperCase();
	if (!UK_POSTCODE.test(compact)) return null;
	return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

/** Short, human-friendly order reference shown to customers. */
export function orderReference(orderId: string): string {
	return orderId.slice(0, 8).toUpperCase();
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
