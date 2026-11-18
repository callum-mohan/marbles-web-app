import { useStore } from '@nanostores/react';
import { $cartCount } from '../stores/cart';

export default function CartCount() {
	const count = useStore($cartCount);
	if (count === 0) return null;

	return (
		<span className="inline-grid min-w-5 place-items-center rounded-full bg-cobalt px-1.5 text-xs font-bold text-white tabular-nums">
			{count}
			<span className="sr-only"> {count === 1 ? 'item' : 'items'}</span>
		</span>
	);
}
