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
				<p className="pointer-events-auto flex items-center gap-3 rounded-md bg-cobalt-night px-4 py-3 text-sm text-paper shadow-lg">
					<span>Your wishlist wasn’t updated. {error}</span>
					<button
						type="button"
						onClick={() => $wishlistError.set(null)}
						className="min-h-6 font-semibold text-cobalt-soft underline underline-offset-4 hover:text-white focus-visible:outline-paper"
					>
						Dismiss
					</button>
				</p>
			)}
		</div>
	);
}
