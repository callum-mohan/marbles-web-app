import { useEffect, useState } from 'react';

interface Props {
	value: number;
	onChange: (value: number) => void;
	min?: number;
	max: number;
	label: string;
	disabled?: boolean;
}

export default function QuantityInput({ value, onChange, min = 1, max, label, disabled = false }: Props) {
	// Keep a draft so the field can be temporarily empty while typing.
	const [draft, setDraft] = useState(String(value));
	useEffect(() => setDraft(String(value)), [value]);

	const commit = () => {
		const parsed = Number.parseInt(draft, 10);
		const next = Number.isNaN(parsed) ? value : Math.min(max, Math.max(min, parsed));
		setDraft(String(next));
		if (next !== value) onChange(next);
	};

	const buttonClass =
		'grid h-11 w-11 place-items-center text-lg text-ink hover:bg-cobalt-soft focus-visible:outline-offset-[-3px] disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent';

	return (
		<div className="inline-flex items-center overflow-hidden rounded-md border border-rule-strong bg-white">
			<button
				type="button"
				className={buttonClass}
				onClick={() => onChange(value - 1)}
				disabled={disabled || value <= min}
				aria-label={`Decrease ${label}`}
			>
				−
			</button>
			<input
				type="number"
				inputMode="numeric"
				min={min}
				max={max}
				value={draft}
				aria-label={label}
				disabled={disabled}
				onChange={(e) => setDraft(e.target.value)}
				onBlur={commit}
				onKeyDown={(e) => e.key === 'Enter' && commit()}
				className="h-11 w-12 border-x border-rule-strong text-center text-ink tabular-nums [appearance:textfield] focus-visible:outline-offset-[-3px] disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
			/>
			<button
				type="button"
				className={buttonClass}
				onClick={() => onChange(value + 1)}
				disabled={disabled || value >= max}
				aria-label={`Increase ${label}`}
			>
				+
			</button>
		</div>
	);
}
