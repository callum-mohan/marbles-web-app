import { formatRating } from '../lib/reviews';

const STAR_PATH = 'M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z';

/** Empty stars are outlines and filled stars are solid, so the rating doesn't rely on colour alone. */
function Stars({ className, filled }: { className: string; filled: boolean }) {
	return (
		<span className={`flex ${className}`}>
			{[0, 1, 2, 3, 4].map((i) => (
				<svg
					key={i}
					viewBox="0 0 20 20"
					className="h-full w-auto shrink-0"
					fill={filled ? 'currentColor' : 'none'}
					stroke="currentColor"
					strokeWidth="1.4"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<path d={STAR_PATH} />
				</svg>
			))}
		</span>
	);
}

interface Props {
	/** 0 to 5; fractions are shown as partly filled stars. */
	rating: number;
	/** Tailwind height class for the stars. */
	size?: string;
}

/** Five stars filled to the rating, announced to screen readers as "Rated 4.5 out of 5". */
export default function StarRating({ rating, size = 'h-4' }: Props) {
	const percent = `${Math.max(0, Math.min(5, rating)) * 20}%`;
	return (
		<span className={`relative inline-flex ${size}`} role="img" aria-label={`Rated ${formatRating(rating)} out of 5`}>
			<Stars className="h-full text-rule-strong" filled={false} />
			<span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: percent }}>
				<Stars className="h-full text-brass" filled />
			</span>
		</span>
	);
}
