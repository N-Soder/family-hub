import { expect, test, type Browser } from '@playwright/test';

// ADR-53 tablet layouts: Home in two columns, and an item opening beside its list instead of
// on its own page. A phone keeps one column and the item's own page.
const PIN = process.env.E2E_PIN ?? '246810';

async function signIn(browser: Browser, width: number, height: number) {
	const page = await browser.newPage({ viewport: { width, height } });
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');
	return page;
}

test('tablet: Home in two columns, a list item opens beside its list', async ({ browser }) => {
	const tablet = await signIn(browser, 820, 1180);
	const cols = tablet.locator('main .home > .col');
	await expect(cols).toHaveCount(2);
	const [left, right] = [(await cols.nth(0).boundingBox())!, (await cols.nth(1).boundingBox())!];
	expect(right.x).toBeGreaterThan(left.x + left.width - 1);
	expect(Math.abs(right.y - left.y)).toBeLessThan(2);

	await tablet.goto('/planner/lists');
	const listName = (await tablet.getByRole('heading', { level: 1 }).first().textContent())!.trim();
	const title = `Lemons ${Math.random().toString(36).slice(2, 6)}`;
	await tablet.getByLabel('New item').fill(title);
	await tablet.getByLabel('New item').press('Enter');
	await tablet.getByRole('link', { name: `Details for ${title}` }).click();
	await tablet.waitForURL(/\/planner\/lists\?item=\d+/);
	const item = tablet.getByRole('complementary', { name: 'Item' });
	await expect(item.getByRole('heading', { name: title, level: 2 })).toBeVisible();
	await expect(tablet.getByRole('heading', { name: listName, level: 1 })).toBeVisible();
	const [listBox, itemBox] = [(await tablet.locator('.list-col').boundingBox())!, (await item.boundingBox())!];
	expect(itemBox.x).toBeGreaterThan(listBox.x + listBox.width - 1);

	// A phone: one column on Home, and the item opens on its own page.
	const phone = await signIn(browser, 390, 844);
	const pcols = phone.locator('main .home > .col');
	const [pl, pr] = [(await pcols.nth(0).boundingBox())!, (await pcols.nth(1).boundingBox())!];
	expect(pr.y).toBeGreaterThan(pl.y + pl.height - 1);
	await phone.goto('/planner/lists');
	await phone.getByRole('link', { name: `Details for ${title}` }).click();
	await phone.waitForURL(/\/planner\/lists\/item\/\d+/);
	await expect(phone.getByRole('heading', { name: title, level: 1 })).toBeVisible();

	// Clean up so the shared e2e database does not collect items.
	await phone.getByText('Delete item').click();
	await phone.getByRole('button', { name: `Delete “${title}”` }).click();
	await phone.waitForURL(/\/planner\/lists/);
});
