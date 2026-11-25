import { type BrowserContext, expect, type Locator, type Page, test } from '@playwright/test';
import { DEMO_CUSTOMER } from '../db/seed/demo-customers';
import { signIn } from './helpers';

const PRODUCT = '/products/classic-cats-eye';
/** Grace Hopper's review, which the demo customer (Ada) votes on. */
const OTHER_REVIEW = 'Great value starter marbles';
/** The demo customer's own review. */
const OWN_REVIEW = 'Exactly like the ones I had as a child';

const reviewItem = (page: Page, title: string): Locator =>
	page.locator('#reviews li').filter({ has: page.getByRole('heading', { name: title }) });

async function helpfulCount(review: Locator): Promise<number> {
	const text = await review
		.getByText(/found this helpful$/)
		.textContent({ timeout: 1000 })
		.catch(() => null);
	return text ? Number.parseInt(text, 10) : 0;
}

/** Signs in as the demo customer, then gives the session to a new context with JavaScript off. */
async function signedInWithoutJs(page: Page): Promise<BrowserContext> {
	await signIn(page, DEMO_CUSTOMER, PRODUCT);
	const browser = page.context().browser();
	if (!browser) throw new Error('No browser');
	return browser.newContext({ storageState: await page.context().storageState(), javaScriptEnabled: false });
}

test('guests are asked to sign in to vote and are brought back to the review', async ({ page }) => {
	await page.goto(PRODUCT);
	const review = reviewItem(page, OTHER_REVIEW);
	await expect(review.getByRole('button', { name: /^Helpful/ })).toHaveCount(0);

	await review.getByRole('link', { name: /^Helpful\? Sign in to vote/ }).click();
	await expect(page).toHaveURL(/\/login\?redirectTo=%2Fproducts%2Fclassic-cats-eye%23review-\d+$/);
});

test('a signed-in customer can mark a review as helpful and undo it, without JavaScript', async ({ page }) => {
	const context = await signedInWithoutJs(page);
	const noJs = await context.newPage();
	await noJs.goto(PRODUCT);
	const review = reviewItem(noJs, OTHER_REVIEW);
	const button = review.getByRole('button', { name: /^Helpful/ });

	// Start from "not voted", in case an earlier run stopped half way.
	if ((await button.getAttribute('aria-pressed')) === 'true') await button.click();
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	const before = await helpfulCount(review);

	await button.click();
	await expect(noJs).toHaveURL(/#review-\d+$/);
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	await expect(review.getByText(new RegExp(`^${before + 1} (person|people) found this helpful$`))).toBeVisible();

	// Submitting the same vote again (e.g. a double click or a resent form) doesn't count twice.
	const reviewId = (await review.getAttribute('id'))?.replace('review-', '') ?? '';
	const resent = await context.request.post(PRODUCT, {
		form: { intent: 'helpful-vote', reviewId, helpful: 'true' },
		headers: { Origin: new URL(noJs.url()).origin },
		maxRedirects: 0,
	});
	expect(resent.status()).toBe(303);
	await noJs.reload();
	await expect(review.getByText(new RegExp(`^${before + 1} (person|people) found this helpful$`))).toBeVisible();

	await button.click();
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	expect(await helpfulCount(review)).toBe(before);
	await context.close();
});

test('customers cannot vote on their own review', async ({ page }) => {
	await signIn(page, DEMO_CUSTOMER, PRODUCT);
	const own = reviewItem(page, OWN_REVIEW);
	await expect(own.getByText('(you)')).toBeVisible();
	await expect(own.getByRole('button', { name: /^Helpful/ })).toHaveCount(0);
	await expect(own.getByRole('link', { name: /Sign in to vote/ })).toHaveCount(0);

	// Even a hand-made request is refused by the server.
	const reviewId = (await own.getAttribute('id'))?.replace('review-', '') ?? '';
	const response = await page.request.post(PRODUCT, {
		form: { intent: 'helpful-vote', reviewId, helpful: 'true' },
		headers: { Origin: new URL(page.url()).origin },
		maxRedirects: 0,
	});
	expect(response.status()).toBe(200);
	expect(await response.text()).toContain('You can’t vote on your own review.');
	await page.reload();
	await expect(own.getByText(/found this helpful$/)).toHaveCount(0);
});
