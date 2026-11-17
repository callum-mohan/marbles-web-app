/** Only same-site paths are allowed as post-sign-in destinations, to avoid open redirects. */
export function safeRedirect(value: string | null | undefined, fallback = '/'): string {
	if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
	return value;
}

/** The sign-in page, returning to `redirectTo` afterwards. */
export function loginUrl(redirectTo: string): string {
	return `/login?${new URLSearchParams({ redirectTo })}`;
}
