import { useId } from 'react';
import { OPTION_KEYS, OPTION_LABELS, type OptionKey, type Product, type Selection } from '../lib/product';

interface Props {
	product: Product;
	selection: Selection;
	onChange: (selection: Selection) => void;
}

export default function VariantPicker({ product, selection, onChange }: Props) {
	const id = useId();
	const keys = OPTION_KEYS.filter((key) => product.options[key]);
	if (keys.length === 0) return null;

	const select = (key: OptionKey, label: string) => onChange({ ...selection, [key]: label });

	return (
		<div className="space-y-5">
			{keys.map((key) => (
				<fieldset key={key}>
					<legend className="mb-2 text-sm font-medium text-stone-700">
						{OPTION_LABELS[key]}: <span className="font-normal text-stone-500">{selection[key]}</span>
					</legend>
					<div className="flex flex-wrap gap-2">
						{product.options[key]!.map((option) => {
							const swatch = 'hex' in option ? option.hex : undefined;
							return (
								<label
									key={option.label}
									className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 transition select-none hover:border-stone-500 has-checked:border-indigo-600 has-checked:bg-indigo-50 has-checked:text-indigo-900 has-checked:ring-1 has-checked:ring-indigo-600 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-indigo-600"
								>
									<input
										type="radio"
										name={`${id}-${key}`}
										value={option.label}
										checked={selection[key] === option.label}
										onChange={() => select(key, option.label)}
										className="sr-only"
									/>
									{swatch && (
										<span
											aria-hidden="true"
											className="h-4 w-4 rounded-full border border-black/10"
											style={{ backgroundColor: swatch }}
										/>
									)}
									{option.label}
								</label>
							);
						})}
					</div>
				</fieldset>
			))}
		</div>
	);
}
