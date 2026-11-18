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
					<legend className="label mb-2">
						{OPTION_LABELS[key]}: <span className="font-normal text-muted">{selection[key]}</span>
					</legend>
					<div className="flex flex-wrap gap-2">
						{product.options[key]?.map((option) => {
							const swatch = 'hex' in option ? option.hex : undefined;
							return (
								<label key={option.label} className="option text-sm">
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
											className="h-5 w-5 rounded-full border border-ink/30"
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
