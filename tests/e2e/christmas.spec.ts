import { expect, test } from '@playwright/test';

// ADR-56: the Christmas surprise is selected on a phone and celebrated in the kid view.
const PIN = process.env.E2E_PIN ?? '246810';

test('Christmas star: set on a phone, shown when the routine is finished', async ({ browser }) => {
	const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
	await phone.goto('/planner/login');
	await phone.getByLabel('PIN').fill(PIN);
	await phone.getByRole('button', { name: 'Unlock' }).click();
	await phone.waitForURL('**/planner');
	await phone.goto('/planner/routines');
	// Every routine today, so whichever one is still open on the tablet gets it.
	const switches = phone.getByRole('button', { name: 'Christmas star', exact: true });
	const count = await switches.count();
	expect(count).toBeGreaterThan(0);
	for (let i = 0; i < count; i++) {
		await switches.first().click();
		await expect(switches).toHaveCount(count - i - 1);
	}
	await expect(phone.getByRole('button', { name: 'Christmas star on' })).toHaveCount(count);

	// Not on a tablet-sized screen, so the kids never see it.
	const tablet = await browser.newPage({ viewport: { width: 1024, height: 768 } });
	await tablet.context().addCookies(await phone.context().cookies());
	await tablet.goto('/planner/routines');
	await expect(tablet.getByRole('button', { name: /Christmas star/ })).toHaveCount(0);

	// Finish a routine that is not finished yet.
	await tablet.goto('/planner/kids');
	const tabs = tablet.locator('.routines [role="tab"]');
	const cards = tablet.locator('.step');
	for (let t = 0; t < Math.max(1, await tabs.count()); t++) {
		if (await tabs.count()) await tabs.nth(t).click();
		await expect(cards.first()).toBeVisible();
		if ((await tablet.locator('.step[aria-pressed="false"]').count()) > 0) break;
	}
	const n = await cards.count();
	for (let i = 0; i < n; i++) {
		if ((await cards.nth(i).getAttribute('aria-pressed')) === 'true') continue;
		await cards.nth(i).focus();
		await tablet.keyboard.press('Enter');
		await tablet.waitForTimeout(800);
	}
	await expect(tablet.locator('.party .big .christmas-star')).toBeVisible();
	await expect(tablet.locator('.party .cname')).toHaveText('Christmas');
	await expect(tablet.locator('.party .cane')).toHaveCount(2);
	// The progress row stays yellow (ADR-50).
	await expect(tablet.locator('.stars .star.lit svg').first()).toHaveCSS('color', 'rgb(244, 167, 44)');
	await tablet.waitForTimeout(1700);
	await tablet.locator('.party').click();
	await expect(tablet.locator('.finished .christmas-star')).toBeVisible();
	await expect(tablet.locator('.finished .cname-small')).toHaveText('Christmas');
});
