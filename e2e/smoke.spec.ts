import { expect, test } from '@playwright/test';
import { DEMO_CUSTOMER } from '../db/seed/demo-customers';
import { signIn } from './helpers';

const PRODUCT = '/products/classic-cats-eye';

test('guests can read reviews and are asked to sign in to write one', async ({ page }) => {
	await page.goto(PRODUCT);
	const reviews = page.locator('#reviews');
	await expect(reviews.getByRole('heading', { name: 'Customer reviews' })).toBeVisible();
	await expect(reviews.getByText('Great value starter marbles')).toBeVisible();
	await expect(reviews.getByRole('link', { name: 'Sign in to review it' })).toBeVisible();
});

test('the demo customer can sign in and sees their own review', async ({ page }) => {
	await signIn(page, DEMO_CUSTOMER, `${PRODUCT}#reviews`);
	await expect(page).toHaveURL(new RegExp(`${PRODUCT}#reviews$`));
	const reviews = page.locator('#reviews');
	await expect(reviews.getByText('(you)')).toBeVisible();
	await expect(reviews.getByText('Edit your review')).toBeVisible();
});
