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
		return <p className="text-stone-600">Loading your cart…</p>;
	}

	const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
	const itemCount = lines.reduce((sum, line) => sum + line.item.quantity, 0);
	const delivery = deliveryCharge(subtotal);
	const hasStockProblem = lines.some((line) => line.item.quantity > line.max);

	if (lines.length === 0) {
		return (
			<div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
				<p className="text-lg font-medium text-stone-900">Your cart is empty.</p>
				<p className="mt-1 text-stone-600">Time to lose some marbles.</p>
				<a
					href="/products"
					className="mt-6 inline-block rounded-lg bg-indigo-600 px-6 py-2.5 font-semibold text-white hover:bg-indigo-500"
				>
					Browse the shop
				</a>
			</div>
		);
	}

	return (
		<div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
			<section aria-label="Cart items">
				{error && (
					<p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
						{error}
					</p>
				)}
				<ul className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
					{lines.map(({ key, item, product, price, max, total }) => (
						<li key={key} className="flex gap-4 p-4 sm:gap-6">
							{/* biome-ignore lint/a11y/useAnchorContent: decorative duplicate of the product name link below. */}
							<a
								href={productUrl(product)}
								className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-stone-50 to-stone-200"
								tabIndex={-1}
								aria-hidden="true"
							>
								<ProductImage product={product} selection={item.selection} />
							</a>
							<div className="flex flex-1 flex-col gap-3 sm:flex-row sm:justify-between">
								<div>
									<h2 className="font-semibold text-stone-900">
										<a href={productUrl(product)} className="hover:underline">
											{product.name}
										</a>
									</h2>
									{describeSelection(item.selection).length > 0 && (
										<ul className="mt-1 text-sm text-stone-600">
											{describeSelection(item.selection).map((line) => (
												<li key={line}>{line}</li>
											))}
										</ul>
									)}
									<p className="mt-1 text-sm text-stone-600">{formatPrice(price)} each</p>
									{item.quantity > max && (
										<p className="mt-1 text-sm font-medium text-red-700">
											{max === 0
												? 'Now out of stock. Please remove it.'
												: `Only ${max} available. Please reduce the quantity.`}
										</p>
									)}
								</div>
								<div className="flex items-center gap-4 sm:flex-col sm:items-end sm:justify-between">
									<p className="font-semibold text-stone-900 sm:order-first">{formatPrice(total)}</p>
									<QuantityInput
										value={item.quantity}
										onChange={(quantity) => setQuantity(key, quantity)}
										max={Math.max(1, max)}
										label={`Quantity of ${product.name}`}
									/>
									<button
										type="button"
										onClick={() => removeFromCart(key)}
										className="text-sm text-stone-600 underline hover:text-red-700"
									>
										Remove<span className="sr-only"> {product.name}</span>
									</button>
								</div>
							</div>
						</li>
					))}
				</ul>
				<button type="button" onClick={clearCart} className="mt-4 text-sm text-stone-600 underline hover:text-red-700">
					Clear cart
				</button>
			</section>

			<aside
				aria-label="Order summary"
				className="h-fit space-y-4 rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-24"
			>
				<h2 className="text-lg font-semibold text-stone-900">Order summary</h2>
				<dl className="space-y-2 text-sm">
					<div className="flex justify-between">
						<dt className="text-stone-600">
							Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})
						</dt>
						<dd className="font-semibold text-stone-900">{formatPrice(subtotal)}</dd>
					</div>
					<div className="flex justify-between">
						<dt className="text-stone-600">Delivery</dt>
						<dd className="text-stone-900">{delivery === 0 ? 'Free' : formatPrice(delivery)}</dd>
					</div>
					{delivery > 0 && (
						<p className="text-xs text-stone-500">
							Free delivery on orders of {formatPrice(FREE_DELIVERY_THRESHOLD)} or more.
						</p>
					)}
					<div className="flex justify-between border-t border-stone-200 pt-2 text-base font-semibold">
						<dt className="text-stone-900">Total</dt>
						<dd className="text-stone-900">{formatPrice(subtotal + delivery)}</dd>
					</div>
				</dl>
				{hasStockProblem ? (
					<>
						<button
							type="button"
							disabled
							aria-describedby="checkout-blocked"
							className="w-full cursor-not-allowed rounded-lg bg-stone-300 px-6 py-2.5 font-semibold text-stone-600"
						>
							Checkout
						</button>
						<p id="checkout-blocked" className="text-sm text-red-700">
							Reduce or remove the items marked above to check out.
						</p>
					</>
				) : (
					<a
						href="/checkout"
						className="block w-full rounded-lg bg-indigo-600 px-6 py-2.5 text-center font-semibold text-white hover:bg-indigo-500"
					>
						Checkout
					</a>
				)}
				<a href="/products" className="block text-center text-sm font-medium text-indigo-700 hover:underline">
					Continue shopping
				</a>
			</aside>
		</div>
	);
}
