import type { ReactNode } from 'react';
import { formatPrice, type Product, priceRange, productUrl } from '../lib/product';
import { formatRating } from '../lib/reviews';
import ProductImage from './ProductImage';
import StarRating from './StarRating';

export function PriceFrom({ product }: { product: Product }) {
	const { min, max } = priceRange(product);
	return (
		<span>
			{min !== max && <span className="text-sm font-normal text-muted">From </span>}
			{formatPrice(min)}
		</span>
	);
}

interface Props {
	product: Product;
	/** Shown over the image's top-right corner, above the card's link (e.g. a wishlist button). */
	children?: ReactNode;
}

export default function ProductCard({ product, children }: Props) {
	const { rating } = product;
	return (
		<article className="product-card">
			<div className="cradle aspect-square border-b border-rule">
				<ProductImage product={product} />
			</div>
			{children && <div className="absolute top-3 right-3 z-10">{children}</div>}
			<div className="flex flex-1 flex-col gap-1.5 p-4">
				<p className="eyebrow">{product.categoryName}</p>
				<h3 className="font-display text-lg leading-snug font-semibold">
					<a href={productUrl(product)} className="product-card-link after:absolute after:inset-0">
						{product.name}
					</a>
				</h3>
				{rating && (
					<p className="flex items-center gap-1.5 text-xs text-muted">
						<StarRating rating={rating.average} size="h-3.5" />
						<span aria-hidden="true">{formatRating(rating.average)}</span>
						<span>
							({rating.count}
							<span className="sr-only"> {rating.count === 1 ? 'review' : 'reviews'}</span>)
						</span>
					</p>
				)}
				<p className="mt-auto pt-2 font-semibold text-ink tabular-nums">
					<PriceFrom product={product} />
				</p>
			</div>
		</article>
	);
}
