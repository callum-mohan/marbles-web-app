import { type Browser, expect, type Locator, type Page, test } from '@playwright/test';
import { DEMO_CUSTOMER, DEMO_CUSTOMERS, type DemoCustomer } from '../db/seed/demo-customers';
import { helpfulCountLabel } from '../src/lib/reviews';
import { demoPassword, signIn } from './helpers';

const PRODUCT = '/products/classic-cats-eye';
// Demo reviews of the Classic Cat's Eye: Ada's (oldest), Grace's, then Alan's (newest).
const ADA_REVIEW = 'Exactly like the ones I had as a child';
const GRACE_REVIEW = 'Great value starter marbles';
const ALAN_REVIEW = 'Fine, but smaller than I expected';
const GRACE = DEMO_CUSTOMERS[1];

const reviewArticle = (page: Page, title: string) =>
	page.locator('#reviews article').filter({ has: page.getByRole('heading', { name: title }) });
const helpfulButton = (page: Page, author: string) =>
	page.getByRole('button', { name: `Mark ${author}’s review as helpful` });

async function helpfulCount(article: Locator): Promise<number> {
	const match = (await article.textContent())?.match(/(\d+) (?:person|people) found this helpful/);
	return match ? Number(match[1]) : 0;
}

async function expectHelpfulCount(article: Locator, count: number): Promise<void> {
	const label = article.getByText(/found this helpful/);
	if (count === 0) await expect(label).toHaveCount(0);
	else await expect(label).toHaveText(helpfulCountLabel(count));
}

/** Takes back a vote left by an earlier run, so the test starts from a known state. */
async function clearVote(button: Locator): Promise<void> {
	if ((await button.getAttribute('aria-pressed')) === 'true') {
		await button.click();
		await expect(button).toHaveAttribute('aria-pressed', 'false');
	}
}

async function reviewOrder(page: Page): Promise<string[]> {
	return page.locator('#reviews article h3').allTextContents();
}

/** A second, signed-in browser for another customer, alongside the test's own page. */
async function signedInPage(browser: Browser, customer: DemoCustomer, path: string): Promise<Page> {
	const context = await browser.newContext({ baseURL: test.info().project.use.baseURL });
	const page = await context.newPage();
	await signIn(page, customer, path);
	return page;
}

test('a customer marks a review as helpful once and can take the vote back', async ({ page, baseURL }) => {
	await signIn(page, DEMO_CUSTOMER, `${PRODUCT}#reviews`);
	const article = reviewArticle(page, GRACE_REVIEW);
	const button = helpfulButton(page, 'Grace H.');
	await clearVote(button);
	const before = await helpfulCount(article);

	// AC1 and AC10: a plain form, pressed with the keyboard.
	await button.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(new RegExp(`${PRODUCT}#reviews$`));
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	await expectHelpfulCount(article, before + 1);

	// AC2a: still pressed after reloading, and a resubmitted vote isn't counted twice.
	await page.reload();
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	const reviewId = await article.locator('input[name="reviewId"]').inputValue();
	for (let i = 0; i < 2; i++) {
		const response = await page.request.post(PRODUCT, {
			form: { intent: 'vote-review', reviewId, helpful: 'true' },
			headers: { Origin: baseURL ?? '' },
			maxRedirects: 0,
		});
		expect(response.status()).toBe(303);
	}
	await page.reload();
	await expectHelpfulCount(article, before + 1);

	// AC2b: pressing again takes the vote back.
	await button.click();
	await expect(button).toHaveAttribute('aria-pressed', 'false');
	await expectHelpfulCount(article, before);
});

test('customers can’t vote on their own review but still see its count', async ({ page, browser, baseURL }) => {
	const grace = await signedInPage(browser, GRACE, `${PRODUCT}#reviews`);
	const graceVote = helpfulButton(grace, 'Ada L.');
	await clearVote(graceVote);
	const before = await helpfulCount(reviewArticle(grace, ADA_REVIEW));
	await graceVote.click();
	await expect(graceVote).toHaveAttribute('aria-pressed', 'true');

	try {
		await signIn(page, DEMO_CUSTOMER, `${PRODUCT}#reviews`);
		const own = reviewArticle(page, ADA_REVIEW);
		await expect(own.getByText('(you)')).toBeVisible();
		await expect(own.getByRole('button')).toHaveCount(0);
		await expectHelpfulCount(own, before + 1);
		await expect(helpfulButton(page, 'Grace H.')).toBeVisible();

		// The server refuses a crafted vote on your own review, too.
		const ownReviewId = await grace
			.locator('#reviews article', { hasText: ADA_REVIEW })
			.locator('input[name="reviewId"]')
			.inputValue();
		const response = await page.request.post(PRODUCT, {
			form: { intent: 'vote-review', reviewId: ownReviewId, helpful: 'true' },
			headers: { Origin: baseURL ?? '' },
			maxRedirects: 0,
		});
		expect(response.status()).toBe(200);
		expect(await response.text()).toContain('You can’t vote on your own review.');
		await page.reload();
		await expectHelpfulCount(own, before + 1);
	} finally {
		await graceVote.click();
		await expect(graceVote).toHaveAttribute('aria-pressed', 'false');
		await grace.context().close();
	}
});

test('guests see helpful counts and can sign in to vote', async ({ page, browser }) => {
	const ada = await signedInPage(browser, DEMO_CUSTOMER, `${PRODUCT}#reviews`);
	const adaVote = helpfulButton(ada, 'Grace H.');
	await clearVote(adaVote);
	const before = await helpfulCount(reviewArticle(ada, GRACE_REVIEW));
	await adaVote.click();
	await expect(adaVote).toHaveAttribute('aria-pressed', 'true');

	try {
		await page.goto(PRODUCT);
		const reviews = page.locator('#reviews');
		await expectHelpfulCount(reviewArticle(page, GRACE_REVIEW), before + 1);
		await expect(reviews.getByRole('button', { name: /review as helpful/ })).toHaveCount(0);

		await reviews.getByRole('link', { name: 'Sign in to vote' }).click();
		await page.getByLabel('Email').fill(DEMO_CUSTOMER.email);
		await page.getByLabel('Password').fill(demoPassword());
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(new RegExp(`${PRODUCT}#reviews$`));
		await expect(helpfulButton(page, 'Grace H.')).toHaveAttribute('aria-pressed', 'true');
	} finally {
		await adaVote.click();
		await expect(adaVote).toHaveAttribute('aria-pressed', 'false');
		await ada.context().close();
	}
});

test('“Most helpful” puts voted reviews first and stays selected after voting, without JavaScript', async ({
	page,
	browser,
}) => {
	await signIn(page, DEMO_CUSTOMER, `${PRODUCT}#reviews`);
	await clearVote(helpfulButton(page, 'Grace H.'));
	await clearVote(helpfulButton(page, 'Alan T.'));

	// AC6: newest first by default, and for unknown values.
	const newestFirst = async () => {
		const order = await reviewOrder(page);
		expect(order.indexOf(ALAN_REVIEW)).toBeLessThan(order.indexOf(GRACE_REVIEW));
	};
	await newestFirst();
	await page.goto(`${PRODUCT}?reviewSort=bogus#reviews`);
	await newestFirst();

	// AC5: the sort control.
	await page.locator('#reviews').getByRole('link', { name: 'Most helpful' }).click();
	await expect(page).toHaveURL(new RegExp(`${PRODUCT}\\?reviewSort=helpful#reviews$`));
	await expect(page.getByRole('link', { name: 'Most helpful' })).toHaveAttribute('aria-current', 'true');

	// AC8 and AC10: vote and take it back in a browser without JavaScript, staying on "Most helpful".
	const noJs = await browser.newContext({
		baseURL: test.info().project.use.baseURL,
		javaScriptEnabled: false,
		storageState: await page.context().storageState(),
	});
	try {
		const plain = await noJs.newPage();
		await plain.goto(`${PRODUCT}?reviewSort=helpful#reviews`);
		const button = helpfulButton(plain, 'Grace H.');
		await button.click();
		await expect(plain).toHaveURL(new RegExp(`${PRODUCT}\\?reviewSort=helpful#reviews$`));
		await expect(button).toHaveAttribute('aria-pressed', 'true');
		let order = await reviewOrder(plain);
		expect(order.indexOf(GRACE_REVIEW)).toBeLessThan(order.indexOf(ALAN_REVIEW));

		await button.click();
		await expect(plain).toHaveURL(new RegExp(`${PRODUCT}\\?reviewSort=helpful#reviews$`));
		await expect(button).toHaveAttribute('aria-pressed', 'false');
		order = await reviewOrder(plain);
		expect(order.indexOf(ALAN_REVIEW)).toBeLessThan(order.indexOf(GRACE_REVIEW));
	} finally {
		await noJs.close();
	}
});
