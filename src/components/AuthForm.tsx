import { actions, isInputError } from 'astro:actions';
import { type SubmitEvent, useState } from 'react';

interface Props {
	mode: 'signIn' | 'signUp';
	/** Same-site path to go to once signed in; already validated by the page. */
	redirectTo: string;
}

type Field = 'name' | 'email' | 'password';

const inputClass = 'field';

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
			<p id={`${name}-error`} className="field-error">
				{fieldErrors[name]}
			</p>
		);

	return (
		<form onSubmit={handleSubmit} noValidate className="space-y-5">
			{error && (
				<p role="alert" className="notice notice-error">
					{error}
				</p>
			)}

			{isSignUp && (
				<div>
					<label htmlFor="name" className="label">
						Name
					</label>
					<input {...fieldProps('name')} type="text" autoComplete="name" required maxLength={100} />
					{fieldError('name')}
				</div>
			)}

			<div>
				<label htmlFor="email" className="label">
					Email
				</label>
				<input {...fieldProps('email')} type="email" autoComplete="email" required maxLength={254} />
				{fieldError('email')}
			</div>

			<div>
				<label htmlFor="password" className="label">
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
						<p id="password-hint" className="hint">
							At least 8 characters.
						</p>
					))}
			</div>

			<button type="submit" disabled={pending} className="btn btn-primary w-full disabled:cursor-wait">
				{pending ? (isSignUp ? 'Creating account…' : 'Signing in…') : isSignUp ? 'Create account' : 'Sign in'}
			</button>
		</form>
	);
}
