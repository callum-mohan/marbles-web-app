import { useId } from 'react';

interface Props {
	colour: string;
	accent: string;
	/** Accessible name; omit for purely decorative marbles. */
	label?: string;
	className?: string;
}

/** Stand-in product artwork until real photos are added to src/assets/products/. */
export default function MarblePlaceholder({ colour, accent, label, className }: Props) {
	// SVG ids are document-global, so each instance needs its own (and useId output contains characters url(#…) dislikes).
	const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');

	return (
		// biome-ignore lint/a11y/noSvgWithoutTitle: role/aria-label or aria-hidden are set via the spread below.
		<svg
			viewBox="0 0 100 100"
			className={className}
			{...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
		>
			<defs>
				<radialGradient id={`${id}-shine`} cx="35%" cy="30%" r="65%">
					<stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
					<stop offset="35%" stopColor="#ffffff" stopOpacity="0.15" />
					<stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
				</radialGradient>
				<radialGradient id={`${id}-shade`} cx="50%" cy="45%" r="55%">
					<stop offset="65%" stopColor="#211a15" stopOpacity="0" />
					<stop offset="100%" stopColor="#211a15" stopOpacity="0.35" />
				</radialGradient>
				<clipPath id={`${id}-clip`}>
					<circle cx="50" cy="47" r="40" />
				</clipPath>
			</defs>
			<ellipse cx="50" cy="93" rx="26" ry="4" fill="#211a15" opacity="0.16" />
			{/* Coloured light thrown through the glass onto the surface below. */}
			<ellipse cx="58" cy="92" rx="13" ry="2.2" fill={colour} opacity="0.45" />
			<circle cx="50" cy="47" r="40" fill={colour} />
			<g clipPath={`url(#${id}-clip)`} fill="none" stroke={accent} strokeLinecap="round" opacity="0.8">
				<path d="M8 58 C 30 28, 55 82, 92 40" strokeWidth="7" />
				<path d="M12 72 C 38 50, 62 96, 90 62" strokeWidth="3" />
			</g>
			<circle cx="50" cy="47" r="40" fill={`url(#${id}-shade)`} />
			<circle cx="50" cy="47" r="40" fill={`url(#${id}-shine)`} />
			<ellipse cx="36" cy="30" rx="9" ry="5" fill="#ffffff" opacity="0.7" transform="rotate(-30 36 30)" />
		</svg>
	);
}
