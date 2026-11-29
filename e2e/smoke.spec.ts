import { expect, type Page, test } from '@playwright/test';
import { DEMO_CUSTOMER, DEMO_CUSTOMERS } from '../db/seed/demo-customers';
import { signIn } from './helpers';

const PRODUCT = '/products/classic-cats-eye';
const VOTER = DEMO_CUSTOMERS[1];
const ADAS_REVIEW = 'Exactly like the ones I had as a child';
const ADAS_HELPFUL_BUTTON = 'Mark Ada L.’s review as helpful';

const reviewItems = (page: Page) => page.locator('#reviews li');
const adasReview = (page: Page) => reviewItems(page).filter({ hasText: ADAS_REVIEW });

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

test('guests see a sign-in link instead of the Helpful button', async ({ page }) => {
	await page.goto(PRODUCT);
	const signInToVote = adasReview(page).getByRole('link', { name: /^Sign in to vote/ });
	await expect(signInToVote).toHaveAttribute('href', `/login?redirectTo=${encodeURIComponent(`${PRODUCT}#reviews`)}`);
	await expect(page.locator('#reviews').getByRole('button', { name: /as helpful$/ })).toHaveCount(0);
});

test('customers cannot mark their own review as helpful', async ({ page, baseURL }) => {
	await signIn(page, DEMO_CUSTOMER, PRODUCT);
	await expect(page.getByRole('button', { name: ADAS_HELPFUL_BUTTON })).toHaveCount(0);
	await expect(
		reviewItems(page)
			.getByRole('button', { name: /as helpful$/ })
			.first(),
	).toBeVisible();

	// Post the vote anyway, as a hand-crafted form would.
	const reviewId = (await adasReview(page).getAttribute('id'))?.replace('review-', '') ?? '';
	const response = await page.request.post(PRODUCT, {
		form: { intent: 'helpful-review', reviewId, helpful: 'true' },
		headers: { Origin: baseURL ?? '' },
		maxRedirects: 0,
	});
	expect(response.status()).toBe(200);
	expect(await response.text()).toContain('You can’t mark your own review as helpful.');
	await page.reload();
	await expect(adasReview(page)).not.toContainText('found this helpful');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('customers can mark a review as helpful by keyboard, and undo it', async ({ page, browser, baseURL }) => {
		// Signing in needs the JavaScript sign-in form, so sign in elsewhere and reuse the session cookies.
		const signInContext = await browser.newContext({ baseURL, javaScriptEnabled: true });
		await signIn(await signInContext.newPage(), VOTER, PRODUCT);
		await page.context().addCookies((await signInContext.storageState()).cookies);
		await signInContext.close();

		await page.goto(PRODUCT);
		const button = page.getByRole('button', { name: ADAS_HELPFUL_BUTTON });
		// Clear a vote left behind by an earlier, failed run.
		if ((await button.getAttribute('aria-pressed')) === 'true') {
			await button.focus();
			await page.keyboard.press('Enter');
		}
		await expect(button).toHaveAttribute('aria-pressed', 'false');
		await expect(adasReview(page)).not.toContainText('found this helpful');
		// Ada's is the oldest review, so with no votes it isn't first.
		await expect(reviewItems(page).first()).not.toContainText(ADAS_REVIEW);
		const reviewId = await adasReview(page).getAttribute('id');

		await button.focus();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(new RegExp(`${PRODUCT}#${reviewId}$`));
		await expect(button).toHaveAttribute('aria-pressed', 'true');
		await expect(adasReview(page)).toContainText('1 person found this helpful');
		await expect(reviewItems(page).first()).toContainText(ADAS_REVIEW);

		await button.focus();
		await page.keyboard.press('Enter');
		await expect(button).toHaveAttribute('aria-pressed', 'false');
		await expect(adasReview(page)).not.toContainText('found this helpful');
	});
});
