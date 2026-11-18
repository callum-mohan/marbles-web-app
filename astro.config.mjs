// @ts-check

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField, fontProviders } from 'astro/config';

import productImages from './integrations/product-images.mjs';

// https://astro.build/config
export default defineConfig({
	vite: {
		plugins: [tailwindcss()],
	},

	integrations: [react(), productImages()],

	// Fonts come from the @fontsource-variable packages and are served from this site: no third-party requests
	// for visitors and no network access needed at build time.
	fonts: [
		{
			provider: fontProviders.local(),
			name: 'Fraunces',
			cssVariable: '--font-fraunces',
			fallbacks: ['Georgia', 'serif'],
			options: {
				variants: [
					{
						src: ['@fontsource-variable/fraunces/files/fraunces-latin-standard-normal.woff2'],
						weight: '100 900',
						style: 'normal',
					},
					{
						src: ['@fontsource-variable/fraunces/files/fraunces-latin-standard-italic.woff2'],
						weight: '100 900',
						style: 'italic',
					},
				],
			},
		},
		{
			provider: fontProviders.local(),
			name: 'Public Sans',
			cssVariable: '--font-public-sans',
			fallbacks: ['system-ui', 'sans-serif'],
			options: {
				variants: [
					{
						src: ['@fontsource-variable/public-sans/files/public-sans-latin-wght-normal.woff2'],
						weight: '100 900',
						style: 'normal',
					},
				],
			},
		},
	],

	// Product images are prebuilt by the product-images integration, so no runtime image service is needed.
	adapter: cloudflare({ imageService: 'passthrough' }),

	// The cart uses its own cookie + Neon, so Astro sessions (and their KV namespace) aren't needed.
	session: false,

	env: {
		schema: {
			DATABASE_URL: envField.string({ context: 'server', access: 'secret' }),
			// Read at runtime so each Worker environment can point at its own Neon branch's auth.
			NEON_AUTH_BASE_URL: envField.string({ context: 'server', access: 'secret', url: true }),
			NEON_AUTH_COOKIE_SECRET: envField.string({ context: 'server', access: 'secret', min: 32 }),
			// Optional so the shop still runs without Stripe; checkout explains that payments aren't set up.
			STRIPE_SECRET_KEY: envField.string({ context: 'server', access: 'secret', optional: true, startsWith: 'sk_' }),
			// Signing secret of the webhook endpoint (/api/stripe/webhook).
			STRIPE_WEBHOOK_SECRET: envField.string({
				context: 'server',
				access: 'secret',
				optional: true,
				startsWith: 'whsec_',
			}),
		},
	},
});
