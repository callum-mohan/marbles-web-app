import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;

// End-to-end tests run locally against the dev server and the Neon branch in .env / .dev.vars (never main).
// They sign in as the demo customers from `npm run db:seed:demo`, so run that first.
export default defineConfig({
	testDir: './e2e',
	fullyParallel: false,
	workers: 1,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'retain-on-failure',
		video: 'retain-on-failure',
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'npm run dev',
		url: `http://localhost:${PORT}`,
		// Reuses a server started with `astro dev --background`.
		reuseExistingServer: true,
		timeout: 120_000,
	},
});
