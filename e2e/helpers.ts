import { expect, type Page } from '@playwright/test';
import type { DemoCustomer } from '../db/seed/demo-customers';

export function demoPassword(): string {
	const password = process.env.DEMO_PASSWORD;
	if (!password)
		throw new Error('DEMO_PASSWORD is not set in .env. See .env.example, then run `npm run db:seed:demo`.');
	return password;
}

/** Signs in through the real form and waits until the header shows the customer. */
export async function signIn(page: Page, customer: DemoCustomer, redirectTo = '/'): Promise<void> {
	await page.goto(`/login?${new URLSearchParams({ redirectTo })}`);
	await page.getByLabel('Email').fill(customer.email);
	await page.getByLabel('Password').fill(demoPassword());
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('link', { name: new RegExp(`^${customer.name}\\s*, your account$`) })).toBeVisible();
}
