import { actions, isInputError } from 'astro:actions';
import { type SubmitEvent, useState } from 'react';

interface Props {
	mode: 'signIn' | 'signUp';
	/** Same-site path to go to once signed in; already validated by the page. */
	redirectTo: string;
}

type Field = 'name' | 'email' | 'password';

const inputClass =
	'mt-1 block h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-stone-900 shadow-sm focus:border-indigo-600 focus:ring-1 focus:ring-indigo-600 focus:outline-none aria-[invalid=true]:border-red-600';

export default function AuthForm({ mode, redirectTo }: Props) {
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
	const isSignUp = mode === 'signUp';

	const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const value = (name: Field) => String(form.get(name) ?? '');

		setPending(true);
		setError(null);
		setFieldErrors({});
		try {
			const { error } = isSignUp
				? await actions.auth.signUp({ name: value('name'), email: value('email'), password: value('password') })
				: await actions.auth.signIn({ email: value('email'), password: value('password') });
			if (!error) {
				// A full navigation, so the header and cart pick up the new session.
				window.location.assign(redirectTo);
				return;
			}
			if (isInputError(error)) {
				const fields = error.fields as Partial<Record<Field, string[]>>;
				setFieldErrors(Object.fromEntries(Object.entries(fields).map(([key, messages]) => [key, messages?.[0]])));
			} else {
				setError(error.message);
			}
		} catch {
			setError('Could not reach the shop. Please try again.');
		}
		setPending(false);
	};

	const fieldProps = (name: Field) => ({
		id: name,
		name,
		className: inputClass,
		'aria-invalid': fieldErrors[name] ? true : undefined,
		'aria-describedby': fieldErrors[name]
			? `${name}-error`
			: name === 'password' && isSignUp
				? 'password-hint'
				: undefined,
	});

	const fieldError = (name: Field) =>
		fieldErrors[name] && (
			<p id={`${name}-error`} className="mt-1 text-sm text-red-700">
				{fieldErrors[name]}
			</p>
		);

	return (
		<form onSubmit={handleSubmit} noValidate className="space-y-5">
			{error && (
				<p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
					{error}
				</p>
			)}

			{isSignUp && (
				<div>
					<label htmlFor="name" className="block text-sm font-medium text-stone-800">
						Name
					</label>
					<input {...fieldProps('name')} type="text" autoComplete="name" required maxLength={100} />
					{fieldError('name')}
				</div>
			)}

			<div>
				<label htmlFor="email" className="block text-sm font-medium text-stone-800">
					Email
				</label>
				<input {...fieldProps('email')} type="email" autoComplete="email" required maxLength={254} />
				{fieldError('email')}
			</div>

			<div>
				<label htmlFor="password" className="block text-sm font-medium text-stone-800">
					Password
				</label>
				<input
					{...fieldProps('password')}
					type="password"
					autoComplete={isSignUp ? 'new-password' : 'current-password'}
					required
					minLength={isSignUp ? 8 : undefined}
					maxLength={128}
				/>
				{fieldError('password') ??
					(isSignUp && (
						<p id="password-hint" className="mt-1 text-sm text-stone-600">
							At least 8 characters.
						</p>
					))}
			</div>

			<button
				type="submit"
				disabled={pending}
				className="h-10 w-full rounded-lg bg-indigo-600 px-6 font-semibold text-white shadow-sm transition hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:bg-indigo-400"
			>
				{pending ? (isSignUp ? 'Creating account…' : 'Signing in…') : isSignUp ? 'Create account' : 'Sign in'}
			</button>
		</form>
	);
}
