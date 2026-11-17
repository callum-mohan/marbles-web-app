// @ts-check
import { defineConfig, envField } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import react from '@astrojs/react';

import cloudflare from '@astrojs/cloudflare';

import productImages from './integrations/product-images.mjs';

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [react(), productImages()],

  // Product images are prebuilt by the product-images integration, so no runtime image service is needed.
  adapter: cloudflare({ imageService: 'passthrough' }),

  // The cart uses its own cookie + Neon, so Astro sessions (and their KV namespace) aren't needed.
  session: false,

  env: {
    schema: {
      DATABASE_URL: envField.string({ context: 'server', access: 'secret' }),
      // Read at runtime so each Worker environment can point at its own Neon branch's auth.
      NEON_AUTH_BASE_URL: envField.string({ context: 'server', access: 'secret', url: true }),
      NEON_AUTH_COOKIE_SECRET: envField.string({ context: 'server', access: 'secret', min: 32 })
    }
  }
});
