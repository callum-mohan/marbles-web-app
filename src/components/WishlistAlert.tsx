import { useStore } from '@nanostores/react';
import { useEffect } from 'react';
import { $wishlistError } from '../stores/wishlist';

/** Announces a wishlist change the shop couldn't make. Render once on each page that has wishlist hearts. */
export default function WishlistAlert() {
	const error = useStore($wishlistError);

	useEffect(() => {
		if (!error) return;
		const timer = setTimeout(() => $wishlistError.set(null), 8000);
		return () => clearTimeout(timer);
	}, [error]);

	return (
		<div role="alert" className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
			{error && (
				<p className="pointer-events-auto flex items-center gap-3 rounded-lg bg-stone-900 px-4 py-3 text-sm text-white shadow-lg">
					<span>Your wishlist wasn’t updated. {error}</span>
					<button
						type="button"
						onClick={() => $wishlistError.set(null)}
						className="font-medium text-stone-300 underline hover:text-white"
					>
						Dismiss
					</button>
				</p>
			)}
		</div>
	);
}
