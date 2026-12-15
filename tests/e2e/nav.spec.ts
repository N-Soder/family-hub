import { expect, test, type Browser } from '@playwright/test';

// ADR-53: phone or tablet by width only. Phones: five tabs at the bottom, Routines from Home.
// Tablets: six links in the header, Routines among them; setup pages show one back link.
const PIN = process.env.E2E_PIN ?? '246810';

async function signIn(browser: Browser, width: number, height: number) {
	const page = await browser.newPage({ viewport: { width, height } });
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');
	return page;
}

test('navigation: six header links on a tablet, five tabs on a phone', async ({ browser }) => {
	const tablet = await signIn(browser, 820, 1180);
	const header = tablet.getByRole('navigation', { name: 'Planner pages' });
	await expect(header.getByRole('link')).toHaveText(['Home', 'Routines', 'Calendar', 'Lists', 'Tasks', 'Library']);
	await expect(tablet.getByRole('navigation', { name: 'Planner', exact: true })).toBeHidden();
	for (const link of await header.getByRole('link').all()) {
		const box = (await link.boundingBox())!;
		expect(box.width).toBeGreaterThanOrEqual(44);
		expect(box.height).toBeGreaterThanOrEqual(44);
	}
	await header.getByRole('link', { name: 'Routines' }).click();
	await tablet.waitForURL('**/planner/routines');
	await expect(header.getByRole('link', { name: 'Routines' })).toHaveAttribute('aria-current', 'page');
	await expect(header.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current', 'page');
	await expect(tablet.locator('main a.back')).toBeHidden();

	// Setup pages are reachable on a tablet, with one back link each.
	await tablet.goto('/planner/settings');
	await expect(tablet.getByRole('link', { name: /Members/ })).toBeVisible();
	await expect(tablet.getByRole('link', { name: /Devices/ })).toBeVisible();
	await tablet.goto('/planner/members');
	await expect(tablet.locator('main a.back')).toHaveText(['Settings']);
	const member = await tablet.locator('main a[href^="/planner/members/"]').first().getAttribute('href');
	await tablet.goto(member!);
	await expect(tablet.locator('main a.back')).toHaveText(['Members']);
	await expect(tablet.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');

	const phone = await signIn(browser, 390, 844);
	const tabs = phone.getByRole('navigation', { name: 'Planner', exact: true });
	await expect(tabs.getByRole('link')).toHaveText(['Home', 'Calendar', 'Lists', 'Tasks', 'Library']);
	await expect(phone.getByRole('navigation', { name: 'Planner pages' })).toBeHidden();
	await phone.goto('/planner/routines');
	await expect(tabs.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
	await expect(phone.locator('main a.back')).toHaveText(['Home']);
	await expect(phone.locator('main a.back')).toBeVisible();
});
