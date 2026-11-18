import { useStore } from '@nanostores/react';
import type { Product } from '../lib/product';
import { $wishlist, $wishlistChanges, isWishlisted } from '../stores/wishlist';
import ProductCard from './ProductCard';
import WishlistButton from './WishlistButton';

interface Props {
	/** Products on the wishlist when the page was rendered, in the order they were saved. */
	products: Product[];
}

/** The wishlist grid. Products un-hearted here disappear straight away. */
export default function WishlistView({ products }: Props) {
	const wishlist = useStore($wishlist);
	const changes = useStore($wishlistChanges);
	const shown = products.filter((p) => isWishlisted(p.id, wishlist, changes, true));

	if (shown.length === 0) {
		return (
			<div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center">
				<p className="font-medium text-stone-900">Your wishlist is empty.</p>
				<p className="mt-1 text-sm text-stone-600">Tap the heart on any marble to save it for later.</p>
				<a
					href="/products"
					className="mt-6 inline-block rounded-lg bg-indigo-600 px-6 py-2.5 font-semibold text-white hover:bg-indigo-500"
				>
					Browse marbles
				</a>
			</div>
		);
	}

	return (
		<>
			<p aria-live="polite" className="text-sm text-stone-600">
				{shown.length} saved {shown.length === 1 ? 'product' : 'products'}
			</p>
			<ul className="mt-4 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
				{shown.map((product) => (
					<li key={product.id} className="flex">
						<ProductCard product={product}>
							<WishlistButton productId={product.id} productName={product.name} initiallySaved signedIn />
						</ProductCard>
					</li>
				))}
			</ul>
		</>
	);
}
