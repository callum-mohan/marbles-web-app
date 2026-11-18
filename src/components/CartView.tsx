import { useStore } from '@nanostores/react';
import { useMemo } from 'react';
import { deliveryCharge, FREE_DELIVERY_THRESHOLD } from '../lib/checkout';
import {
	cartItemKey,
	describeSelection,
	formatPrice,
	isValidSelection,
	maxPacks,
	type Product,
	productUrl,
	unitPrice,
} from '../lib/product';
import { $cart, $cartError, $cartLoaded, clearCart, removeFromCart, setQuantity } from '../stores/cart';
import ProductImage from './ProductImage';
import QuantityInput from './QuantityInput';

export default function CartView({ products }: { products: Product[] }) {
	const items = useStore($cart);
	const loaded = useStore($cartLoaded);
	const error = useStore($cartError);
	const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

	// Prices, details and stock always come from the current catalogue.
	const lines = useMemo(
		() =>
			items.flatMap((item) => {
				const product = productsById.get(item.productId);
				if (!product || !isValidSelection(product, item.selection)) return [];
				const price = unitPrice(product, item.selection);
				const max = maxPacks(product, item.selection, items);
				return [{ key: cartItemKey(item), item, product, price, max, total: price * item.quantity }];
			}),
		[items, productsById],
	);

	if (!loaded && lines.length === 0) {
		return <p className="text-muted">Loading your cart…</p>;
	}

	const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
	const itemCount = lines.reduce((sum, line) => sum + line.item.quantity, 0);
	const delivery = deliveryCharge(subtotal);
	const hasStockProblem = lines.some((line) => line.item.quantity > line.max);

	if (lines.length === 0) {
		return (
			<div className="empty-state">
				<p className="font-display text-2xl font-semibold text-ink">Your cart is empty.</p>
				<p className="mt-2 text-muted">Time to lose some marbles.</p>
				<a href="/products" className="btn btn-primary mt-6">
					Browse the shop
				</a>
			</div>
		);
	}

	return (
		<div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
			<section aria-label="Cart items">
				{error && (
					<p role="alert" className="notice notice-error mb-4">
						{error}
					</p>
				)}
				<ul className="panel divide-y divide-rule">
					{lines.map(({ key, item, product, price, max, total }) => (
						<li key={key} className="flex gap-4 p-4 sm:gap-6">
							{/* biome-ignore lint/a11y/useAnchorContent: decorative duplicate of the product name link below. */}
							<a
								href={productUrl(product)}
								className="cradle h-24 w-24 shrink-0 rounded-md border border-rule"
								tabIndex={-1}
								aria-hidden="true"
							>
								<ProductImage product={product} selection={item.selection} />
							</a>
							<div className="flex flex-1 flex-col gap-3 sm:flex-row sm:justify-between">
								<div>
									<h2 className="font-display text-lg font-semibold">
										<a
											href={productUrl(product)}
											className="underline decoration-transparent underline-offset-4 hover:decoration-current"
										>
											{product.name}
										</a>
									</h2>
									{describeSelection(item.selection).length > 0 && (
										<ul className="mt-1 text-sm text-muted">
											{describeSelection(item.selection).map((line) => (
												<li key={line}>{line}</li>
											))}
										</ul>
									)}
									<p className="mt-1 text-sm text-muted">{formatPrice(price)} each</p>
									{item.quantity > max && (
										<p className="mt-1 text-sm font-semibold text-danger">
											{max === 0
												? 'Now out of stock. Please remove it.'
												: `Only ${max} available. Please reduce the quantity.`}
										</p>
									)}
								</div>
								<div className="flex items-center gap-4 sm:flex-col sm:items-end sm:justify-between">
									<p className="font-semibold text-ink tabular-nums sm:order-first">{formatPrice(total)}</p>
									<QuantityInput
										value={item.quantity}
										onChange={(quantity) => setQuantity(key, quantity)}
										max={Math.max(1, max)}
										label={`Quantity of ${product.name}`}
									/>
									<button
										type="button"
										onClick={() => removeFromCart(key)}
										className="link-quiet link-danger min-h-6 text-sm"
									>
										Remove<span className="sr-only"> {product.name}</span>
									</button>
								</div>
							</div>
						</li>
					))}
				</ul>
				<button type="button" onClick={clearCart} className="link-quiet link-danger mt-4 min-h-6 text-sm">
					Clear cart
				</button>
			</section>

			<aside aria-label="Order summary" className="panel h-fit space-y-4 p-6 lg:sticky lg:top-28">
				<h2 className="font-display text-xl font-semibold">Order summary</h2>
				<dl className="space-y-2 text-sm">
					<div className="flex justify-between">
						<dt className="text-muted">
							Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})
						</dt>
						<dd className="font-semibold text-ink tabular-nums">{formatPrice(subtotal)}</dd>
					</div>
					<div className="flex justify-between">
						<dt className="text-muted">Delivery</dt>
						<dd className="text-ink tabular-nums">{delivery === 0 ? 'Free' : formatPrice(delivery)}</dd>
					</div>
					{delivery > 0 && (
						<p className="text-xs text-muted">
							Free delivery on orders of {formatPrice(FREE_DELIVERY_THRESHOLD)} or more.
						</p>
					)}
					<div className="flex justify-between border-t border-rule pt-3 text-base font-semibold">
						<dt className="text-ink">Total</dt>
						<dd className="font-display text-xl text-ink tabular-nums">{formatPrice(subtotal + delivery)}</dd>
					</div>
				</dl>
				{hasStockProblem ? (
					<>
						<button type="button" disabled aria-describedby="checkout-blocked" className="btn btn-primary w-full">
							Checkout
						</button>
						<p id="checkout-blocked" className="text-sm font-semibold text-danger">
							Reduce or remove the items marked above to check out.
						</p>
					</>
				) : (
					<a href="/checkout" className="btn btn-primary w-full">
						Checkout
					</a>
				)}
				<a href="/products" className="link block text-center text-sm">
					Continue shopping
				</a>
			</aside>
		</div>
	);
}
