import { marbleColours, type Product, type Selection } from '../lib/product';
import MarblePlaceholder from './MarblePlaceholder';

interface Props {
	product: Product;
	selection?: Selection;
	className?: string;
	loading?: 'lazy' | 'eager';
}

export default function ProductImage({ product, selection, className = '', loading = 'lazy' }: Props) {
	if (product.imageSrc) {
		return (
			<img
				src={product.imageSrc}
				alt={product.name}
				loading={loading}
				className={`h-full w-full object-cover ${className}`.trim()}
			/>
		);
	}

	const { colour, accent } = marbleColours(product, selection);
	const colourName = selection?.colour ? `${selection.colour} ` : '';
	return (
		<MarblePlaceholder
			colour={colour}
			accent={accent}
			label={`${colourName}${product.name}`}
			className={`h-full w-full p-[12%] ${className}`.trim()}
		/>
	);
}
