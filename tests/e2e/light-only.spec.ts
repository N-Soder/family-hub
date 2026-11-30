import { expect, test } from '@playwright/test';

// Light only (ADR-42): a dark device, even with dark stored by an older version, gets the light page.
const PIN = process.env.E2E_PIN ?? '246810';

test.use({ colorScheme: 'dark' });

test('light on a dark device with dark stored', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('fh-theme', 'dark'));
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');

	await page.goto('/planner/settings');
	await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
	await expect(page.getByRole('radiogroup', { name: 'Theme' })).toHaveCount(0);

	// Settings before kid view: once opened, kid view keeps the device there.
	for (const path of ['/planner', '/planner/settings', '/planner/kids']) {
		await page.goto(path);
		await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 248, 238)');
		await expect(page.locator('html')).toHaveCSS('color-scheme', /^(only light|light only)$/);
		await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fff8ee');
	}
});
