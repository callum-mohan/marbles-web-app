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
			<div className="empty-state">
				<p className="font-display text-2xl font-semibold text-ink">Your wishlist is empty.</p>
				<p className="mt-2 text-muted">Select the heart on any marble so you don’t lose track of it.</p>
				<a href="/products" className="btn btn-primary mt-6">
					Browse marbles
				</a>
			</div>
		);
	}

	return (
		<>
			<p aria-live="polite" className="text-sm text-muted">
				{shown.length} saved {shown.length === 1 ? 'product' : 'products'}
			</p>
			<h2 className="sr-only">Saved marbles</h2>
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
