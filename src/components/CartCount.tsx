import { useStore } from '@nanostores/react';
import { $cartCount } from '../stores/cart';

export default function CartCount() {
	const count = useStore($cartCount);
	if (count === 0) return null;

	return (
		<span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-indigo-600 px-1.5 text-xs font-semibold text-white">
			{count}
			<span className="sr-only"> {count === 1 ? 'item' : 'items'}</span>
		</span>
	);
}
