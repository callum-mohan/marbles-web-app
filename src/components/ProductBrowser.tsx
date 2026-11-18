import { useEffect, useMemo, useState } from 'react';
import { type Category, OPTION_KEYS, type Product, priceRange } from '../lib/product';
import ProductCard from './ProductCard';
import WishlistButton from './WishlistButton';

const SORTS = {
	featured: 'Featured',
	'price-asc': 'Price: low to high',
	'price-desc': 'Price: high to low',
	name: 'Name: A–Z',
} as const;
type SortKey = keyof typeof SORTS;

const isSortKey = (value: string): value is SortKey => value in SORTS;

interface Filters {
	query: string;
	/** Category slug, or '' for all. */
	category: string;
	sort: SortKey;
}

const DEFAULT_FILTERS: Filters = { query: '', category: '', sort: 'featured' };

function readFilters(search: string, categories: Category[]): Filters {
	const params = new URLSearchParams(search);
	const category = params.get('category') ?? '';
	const sort = params.get('sort') ?? '';
	return {
		query: params.get('q') ?? '',
		category: categories.some((c) => c.slug === category) ? category : '',
		sort: isSortKey(sort) ? sort : 'featured',
	};
}

function toSearch({ query, category, sort }: Filters): string {
	const params = new URLSearchParams();
	if (query.trim()) params.set('q', query.trim());
	if (category) params.set('category', category);
	if (sort !== 'featured') params.set('sort', sort);
	const search = params.toString();
	return search ? `?${search}` : '';
}

function searchText(product: Product): string {
	const optionLabels = OPTION_KEYS.flatMap((key) => product.options[key]?.map((o) => o.label) ?? []);
	return [product.name, product.description, product.categoryName, ...optionLabels].join(' ').toLowerCase();
}

interface Props {
	products: Product[];
	categories: Category[];
	signedIn: boolean;
	/** Ids of products on the signed-in customer's wishlist when the page was rendered. */
	wishlist: string[];
}

export default function ProductBrowser({ products, categories, signedIn, wishlist }: Props) {
	const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
	const [ready, setReady] = useState(false);

	// Static HTML can't know the query string, so apply URL filters after hydration.
	useEffect(() => {
		setFilters(readFilters(window.location.search, categories));
		setReady(true);
	}, [categories]);

	useEffect(() => {
		if (!ready) return;
		const search = toSearch(filters);
		if (search !== window.location.search) {
			window.history.replaceState(null, '', `${window.location.pathname}${search}`);
		}
	}, [filters, ready]);

	const index = useMemo(() => new Map(products.map((p) => [p.id, searchText(p)])), [products]);

	const results = useMemo(() => {
		const terms = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
		const matches = products.filter(
			(p) =>
				(!filters.category || p.category === filters.category) &&
				terms.every((term) => index.get(p.id)?.includes(term)),
		);

		const byMinPrice = (p: Product) => priceRange(p).min;
		switch (filters.sort) {
			case 'price-asc':
				return [...matches].sort((a, b) => byMinPrice(a) - byMinPrice(b));
			case 'price-desc':
				return [...matches].sort((a, b) => byMinPrice(b) - byMinPrice(a));
			case 'name':
				return [...matches].sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
			default:
				return [...matches].sort((a, b) => Number(b.featured) - Number(a.featured));
		}
	}, [products, index, filters]);

	const update = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));
	const isFiltered = filters.query.trim() !== '' || filters.category !== '';
	const activeCategory = categories.find((c) => c.slug === filters.category);

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-end">
				<label className="flex-1">
					<span className="label">Search</span>
					<input
						type="search"
						value={filters.query}
						onChange={(e) => update({ query: e.target.value })}
						placeholder="Try “swirl”, “35mm” or “blue”"
						className="field"
					/>
				</label>
				<label>
					<span className="label">Sort by</span>
					<select
						value={filters.sort}
						onChange={(e) => update({ sort: e.target.value as SortKey })}
						className="field sm:w-56"
					>
						{Object.entries(SORTS).map(([value, label]) => (
							<option key={value} value={value}>
								{label}
							</option>
						))}
					</select>
				</label>
			</div>

			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset's min-content width would stop the pills wrapping. */}
			<div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
				<button
					type="button"
					aria-pressed={filters.category === ''}
					onClick={() => update({ category: '' })}
					className="chip"
				>
					All
				</button>
				{categories.map((c) => (
					<button
						key={c.slug}
						type="button"
						aria-pressed={filters.category === c.slug}
						onClick={() => update({ category: c.slug })}
						className="chip"
					>
						{c.name}
					</button>
				))}
			</div>

			<div className="flex items-baseline justify-between gap-4 border-b border-rule pb-3">
				<p aria-live="polite" className="text-sm text-muted">
					{results.length} {results.length === 1 ? 'product' : 'products'}
					{activeCategory && ` in ${activeCategory.name}`}
					{filters.query.trim() && ` matching “${filters.query.trim()}”`}
				</p>
				{isFiltered && (
					<button
						type="button"
						onClick={() => update({ query: '', category: '' })}
						className="link inline-flex min-h-6 items-center text-sm"
					>
						Clear filters
					</button>
				)}
			</div>

			<h2 className="sr-only">Results</h2>
			{results.length > 0 ? (
				<ul className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
					{results.map((product) => (
						<li key={product.id} className="flex">
							<ProductCard product={product}>
								<WishlistButton
									productId={product.id}
									productName={product.name}
									initiallySaved={wishlist.includes(product.id)}
									signedIn={signedIn}
								/>
							</ProductCard>
						</li>
					))}
				</ul>
			) : (
				<div className="empty-state">
					<p className="font-display text-xl font-semibold text-ink">No marbles here. They must have rolled off.</p>
					<p className="mt-2 text-muted">Try a different search term or category.</p>
				</div>
			)}
		</div>
	);
}
