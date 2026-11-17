import { formatPrice, priceRange, productUrl, type Product } from '../lib/product';
import ProductImage from './ProductImage';

export function PriceFrom({ product }: { product: Product }) {
	const { min, max } = priceRange(product);
	return (
		<span>
			{min !== max && <span className="text-sm font-normal text-stone-500">From </span>}
			{formatPrice(min)}
		</span>
	);
}

export default function ProductCard({ product }: { product: Product }) {
	return (
		<article className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
			<div className="aspect-square bg-gradient-to-br from-stone-50 to-stone-200">
				<ProductImage product={product} />
			</div>
			<div className="flex flex-1 flex-col gap-1 p-4">
				<p className="text-xs font-medium tracking-wide text-indigo-600 uppercase">
					{product.categoryName}
				</p>
				<h3 className="font-semibold text-stone-900">
					<a href={productUrl(product)} className="after:absolute after:inset-0 focus:outline-none">
						{product.name}
					</a>
				</h3>
				<p className="mt-auto pt-2 font-semibold text-stone-900">
					<PriceFrom product={product} />
				</p>
			</div>
		</article>
	);
}
