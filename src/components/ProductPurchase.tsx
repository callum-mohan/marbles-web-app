import { useStore } from '@nanostores/react';
import { type ReactNode, useEffect, useState } from 'react';
import { loginUrl } from '../lib/auth/redirect';
import {
	defaultSelection,
	formatPrice,
	LOW_STOCK_THRESHOLD,
	maxPacks,
	type Product,
	productUrl,
	selectionKey,
	unitPrice,
} from '../lib/product';
import { formatRating } from '../lib/reviews';
import { $cart, $cartError, addToCart } from '../stores/cart';
import ProductImage from './ProductImage';
import QuantityInput from './QuantityInput';
import StarRating from './StarRating';
import VariantPicker from './VariantPicker';
import WishlistButton from './WishlistButton';

interface Props {
	product: Product;
	/** Guests are asked to sign in before adding to the cart. */
	signedIn: boolean;
	/** Whether the product was on the customer's wishlist when the page was rendered. */
	wishlisted: boolean;
	/** Static description markup rendered by Astro. */
	children?: ReactNode;
}

export default function ProductPurchase({ product, signedIn, wishlisted, children }: Props) {
	const [selection, setSelection] = useState(() => defaultSelection(product));
	const [quantity, setQuantity] = useState(1);
	const [status, setStatus] = useState<'idle' | 'added' | 'failed'>('idle');
	const cart = useStore($cart);
	const cartError = useStore($cartError);

	useEffect(() => {
		if (status !== 'added') return;
		const timer = setTimeout(() => setStatus('idle'), 4000);
		return () => clearTimeout(timer);
	}, [status]);

	const price = unitPrice(product, selection);
	const key = selectionKey(product.id, selection);
	const inCart = cart.find((item) => selectionKey(item.productId, item.selection) === key)?.quantity ?? 0;
	// Packs that fit in stock, and how many more of those this visitor can still add.
	const inStock = maxPacks(product, selection);
	const canAdd = Math.max(0, maxPacks(product, selection, cart) - inCart);

	// Keep the chosen quantity within what can still be added when the selection or cart changes.
	useEffect(() => {
		setQuantity((q) => Math.max(1, Math.min(q, canAdd)));
	}, [canAdd]);

	const wishlistButton = (
		<WishlistButton
			productId={product.id}
			productName={product.name}
			initiallySaved={wishlisted}
			signedIn={signedIn}
			appearance="labelled"
		/>
	);

	const handleAdd = async () => {
		setStatus('added');
		const ok = await addToCart(product.id, selection, quantity);
		if (!ok) setStatus('failed');
	};

	return (
		<div className="grid gap-8 md:grid-cols-2 lg:gap-14">
			<div className="aspect-square overflow-hidden rounded-3xl bg-gradient-to-br from-stone-50 to-stone-200">
				<ProductImage product={product} selection={selection} loading="eager" />
			</div>

			<div className="flex flex-col gap-6">
				<div>
					<p className="text-sm font-medium tracking-wide text-indigo-600 uppercase">
						<a href={`/products?category=${product.category}`} className="hover:underline">
							{product.categoryName}
						</a>
					</p>
					<h1 className="mt-1 text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">{product.name}</h1>
					<a
						href="#reviews"
						className="mt-2 inline-flex items-center gap-2 text-sm text-stone-600 hover:text-indigo-700"
					>
						{product.rating ? (
							<>
								<StarRating rating={product.rating.average} />
								<span aria-hidden="true">{formatRating(product.rating.average)}</span>
								<span className="underline">
									{product.rating.count} {product.rating.count === 1 ? 'review' : 'reviews'}
								</span>
							</>
						) : (
							<span className="underline">No reviews yet</span>
						)}
					</a>
					<p className="mt-3 text-2xl font-semibold text-stone-900">{formatPrice(price)}</p>
				</div>

				{children}

				<VariantPicker product={product} selection={selection} onChange={setSelection} />

				<p className="text-sm font-medium" aria-live="polite">
					{inStock === 0 ? (
						<span className="text-red-700">Out of stock</span>
					) : inStock <= LOW_STOCK_THRESHOLD ? (
						<span className="text-amber-700">Only {inStock} left</span>
					) : (
						<span className="text-emerald-700">In stock</span>
					)}
					{inStock > 0 && inCart > 0 && <span className="font-normal text-stone-600"> · {inCart} in your cart</span>}
				</p>

				{signedIn || inStock === 0 ? (
					<div className="flex flex-wrap items-center gap-3">
						<QuantityInput
							value={quantity}
							onChange={setQuantity}
							max={Math.max(1, canAdd)}
							label="Quantity"
							disabled={canAdd === 0}
						/>
						<button
							type="button"
							onClick={handleAdd}
							disabled={canAdd === 0}
							className="h-10 flex-1 rounded-lg bg-indigo-600 px-6 font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600 sm:flex-none"
						>
							{inStock === 0
								? 'Out of stock'
								: canAdd === 0
									? 'All available stock is in your cart'
									: `Add to cart · ${formatPrice(price * quantity)}`}
						</button>
						{wishlistButton}
					</div>
				) : (
					<div className="flex flex-wrap items-center gap-3">
						<a
							href={loginUrl(productUrl(product))}
							className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-6 font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
						>
							Sign in to add to cart
						</a>
						{wishlistButton}
					</div>
				)}

				<p role="status" className="min-h-6 text-sm">
					{status === 'added' && (
						<span className="text-emerald-700">
							Added to your cart.{' '}
							<a href="/cart" className="font-medium underline">
								View cart
							</a>
						</span>
					)}
					{status === 'failed' && cartError && <span className="text-red-700">{cartError}</span>}
				</p>
			</div>
		</div>
	);
}
