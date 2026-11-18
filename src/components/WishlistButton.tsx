import { useStore } from '@nanostores/react';
import { loginUrl } from '../lib/auth/redirect';
import { productUrl } from '../lib/product';
import { $wishlist, $wishlistChanges, isWishlisted, setWishlisted } from '../stores/wishlist';

interface Props {
	productId: string;
	productName: string;
	/** Whether the product was on the wishlist when the page was rendered. */
	initiallySaved: boolean;
	/** Guests are sent to sign in, then back to this page. */
	signedIn: boolean;
	/** `icon` is a round button for product cards; `labelled` adds text for the product page. */
	appearance?: 'icon' | 'labelled';
}

function Heart({ filled }: { filled: boolean }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			className={`h-5 w-5 shrink-0 ${filled ? 'text-cobalt' : ''}`}
			fill={filled ? 'currentColor' : 'none'}
			stroke="currentColor"
			strokeWidth="1.8"
		>
			<path
				strokeLinejoin="round"
				d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.8 3.6 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.4 0 5.5 3.3 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z"
			/>
		</svg>
	);
}

export default function WishlistButton({
	productId,
	productName,
	initiallySaved,
	signedIn,
	appearance = 'icon',
}: Props) {
	const saved = isWishlisted(productId, useStore($wishlist), useStore($wishlistChanges), initiallySaved);

	const iconClass =
		'relative z-10 flex h-10 w-10 items-center justify-center rounded-full border border-rule-strong bg-card text-ink-soft transition-colors hover:border-ink hover:text-ink';
	const labelledClass = 'btn btn-secondary text-sm';
	const className = appearance === 'icon' ? iconClass : labelledClass;
	const label = appearance === 'labelled' ? (saved ? 'Saved to wishlist' : 'Save to wishlist') : null;

	if (!signedIn) {
		return (
			<a
				href={loginUrl(productUrl({ id: productId }))}
				className={className}
				aria-label={label ? undefined : `Sign in to save ${productName} to your wishlist`}
				onClick={(event) => {
					// Come back to the page the heart was on (which may be a list), not just the product.
					event.preventDefault();
					window.location.assign(loginUrl(window.location.pathname + window.location.search));
				}}
			>
				<Heart filled={false} />
				{label}
			</a>
		);
	}

	return (
		<button
			type="button"
			// The labelled button's text already says whether it's saved.
			aria-pressed={label ? undefined : saved}
			aria-label={label ? undefined : `Save ${productName} to your wishlist`}
			onClick={() => void setWishlisted(productId, !saved)}
			className={className}
		>
			<Heart filled={saved} />
			{label}
		</button>
	);
}
