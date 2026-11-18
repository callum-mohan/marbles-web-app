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
			<div className="cradle aspect-square rounded-lg border border-rule md:sticky md:top-28 md:self-start">
				<ProductImage product={product} selection={selection} loading="eager" />
			</div>

			<div className="flex flex-col gap-6">
				<div>
					<p className="eyebrow">
						<a href={`/products?category=${product.category}`} className="underline-offset-4 hover:underline">
							{product.categoryName}
						</a>
					</p>
					<h1 className="heading-page mt-2">{product.name}</h1>
					<a href="#reviews" className="mt-3 inline-flex min-h-6 items-center gap-2 text-sm text-muted hover:text-ink">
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
					<p className="mt-4 font-display text-3xl font-semibold text-ink tabular-nums">{formatPrice(price)}</p>
				</div>

				{children}

				<VariantPicker product={product} selection={selection} onChange={setSelection} />

				<p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold" aria-live="polite">
					{inStock === 0 ? (
						<span className="text-danger">Out of stock</span>
					) : inStock <= LOW_STOCK_THRESHOLD ? (
						<span className="text-brass-deep">Only {inStock} left</span>
					) : (
						<span className="text-cullet">In stock</span>
					)}
					{inStock > 0 && inCart > 0 && <span className="font-normal text-muted"> · {inCart} in your cart</span>}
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
							className="btn btn-primary flex-1 sm:flex-none"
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
						<a href={loginUrl(productUrl(product))} className="btn btn-primary">
							Sign in to add to cart
						</a>
						{wishlistButton}
					</div>
				)}

				<p role="status" className="min-h-6 text-sm">
					{status === 'added' && (
						<span className="font-semibold text-cullet">
							Added to your cart.{' '}
							<a href="/cart" className="underline underline-offset-4">
								View cart
							</a>
						</span>
					)}
					{status === 'failed' && cartError && <span className="font-semibold text-danger">{cartError}</span>}
				</p>
			</div>
		</div>
	);
}
