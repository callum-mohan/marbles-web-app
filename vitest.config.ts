import { defineConfig } from 'vitest/config';

// Unit tests for plain TypeScript in src/lib. Anything that needs the database or a browser belongs in e2e/ (Playwright).
export default defineConfig({
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node',
	},
});
