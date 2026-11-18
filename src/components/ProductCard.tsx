import type { ReactNode } from 'react';
import { formatPrice, type Product, priceRange, productUrl } from '../lib/product';
import { formatRating } from '../lib/reviews';
import ProductImage from './ProductImage';
import StarRating from './StarRating';

export function PriceFrom({ product }: { product: Product }) {
	const { min, max } = priceRange(product);
	return (
		<span>
			{min !== max && <span className="text-sm font-normal text-stone-500">From </span>}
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
		<article className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
			<div className="aspect-square bg-gradient-to-br from-stone-50 to-stone-200">
				<ProductImage product={product} />
			</div>
			{children && <div className="absolute top-3 right-3 z-10">{children}</div>}
			<div className="flex flex-1 flex-col gap-1 p-4">
				<p className="text-xs font-medium tracking-wide text-indigo-600 uppercase">{product.categoryName}</p>
				<h3 className="font-semibold text-stone-900">
					<a href={productUrl(product)} className="after:absolute after:inset-0 focus:outline-none">
						{product.name}
					</a>
				</h3>
				{rating && (
					<p className="flex items-center gap-1.5 text-xs text-stone-600">
						<StarRating rating={rating.average} size="h-3.5" />
						<span aria-hidden="true">{formatRating(rating.average)}</span>
						<span>
							({rating.count}
							<span className="sr-only"> {rating.count === 1 ? 'review' : 'reviews'}</span>)
						</span>
					</p>
				)}
				<p className="mt-auto pt-2 font-semibold text-stone-900">
					<PriceFrom product={product} />
				</p>
			</div>
		</article>
	);
}
