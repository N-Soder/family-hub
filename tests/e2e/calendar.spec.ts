import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { writeDemoCalendar } from '../../src/lib/server/demo';

// The Calendar tab (ADR-45), phone-sized: week first, back in time, month, search and the jump
// from a result to its week. Needs the local server (it writes the demo feeds beside it).
const PIN = process.env.E2E_PIN ?? '246810';
const SHOTS = process.env.E2E_SHOTS;
const DIR = './data/e2e-calendar';

test.skip(Boolean(process.env.E2E_BASE_URL), 'writes calendar files next to the local server');
test.use({ viewport: { width: 390, height: 844 } });
test.beforeAll(() => writeDemoCalendar(DIR, { tz: 'Australia/Perth' }));
test.afterAll(() => fs.rmSync(DIR, { recursive: true, force: true }));

test('calendar: week, back and forward, month, search', async ({ page }) => {
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');

	const tabs = page.getByRole('navigation', { name: 'Planner', exact: true });
	const views = page.getByRole('navigation', { name: 'Calendar view' });
	await tabs.getByRole('link', { name: 'Calendar' }).click();
	await page.waitForURL(/\/planner\/calendar$/);
	await expect(tabs.getByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page');
	await expect(views.getByRole('link', { name: 'Week' })).toHaveAttribute('aria-current', 'page');
	await expect(page.locator('ol.week > li')).toHaveCount(7);
	await expect(page.locator('ol.week > li.today')).toContainText('Swim lessons');
	// Only what the calendars say: no routine day types (ADR-46).
	await expect(page.locator('ol.week > li.today')).not.toContainText('Ari ·');
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-week.png`, fullPage: true });

	// Back a week and home again.
	const range = page.locator('.range');
	const thisWeek = await range.innerText();
	await page.getByRole('link', { name: 'Previous week' }).click();
	await expect(range).not.toHaveText(thisWeek);
	// Stepping only shows another week; it does not tint its Monday as a chosen day.
	await expect(page.locator('ol.week > li')).toHaveCount(7);
	await expect(page.locator('ol.week > li.picked')).toHaveCount(0);
	await page.getByRole('link', { name: 'Today' }).click();
	await expect(range).toHaveText(thisWeek);

	// Month: today chosen, tap another day to read it underneath.
	await views.getByRole('link', { name: 'Month' }).click();
	await page.waitForURL(/view=month/);
	await expect(page.locator('a.cell.today')).toHaveAttribute('aria-current', 'date');
	await expect(page.locator('section.chosen')).toContainText('Swim lessons');
	const otherDay = page.locator('a.cell:not(.today):not(.out)').first();
	const otherDate = (await otherDay.getAttribute('href'))!.split('date=')[1];
	await otherDay.click();
	await views.getByRole('link', { name: 'Week' }).click();
	await expect(page.locator(`li.picked#d-${otherDate}`)).toBeVisible();
	await views.getByRole('link', { name: 'Month' }).click();
	await page.getByRole('link', { name: 'Next month' }).click();
	await page.locator('a.cell:not(.out)').nth(14).click();
	await expect(page.locator('a.cell:not(.out)').nth(14)).toHaveAttribute('aria-current', 'date');
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-month-next.png`, fullPage: true });
	await page.getByRole('link', { name: 'Today' }).click();
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-month.png`, fullPage: true });

	// Search finds past visits; a result opens its week.
	await page.getByRole('link', { name: 'Search the calendar' }).click();
	await page.waitForURL(/\/planner\/calendar\/search$/);
	const box = page.getByRole('searchbox', { name: 'Search events' });
	await expect(box).toBeFocused();
	await box.fill('dentist');
	await box.press('Enter');
	await page.waitForURL(/q=dentist/);
	await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible();
	const hits = page.locator('ul.hits li a');
	await expect(hits).toHaveCount(3);
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-search.png`, fullPage: true });
	await hits.last().click();
	await page.waitForURL(/\/planner\/calendar\?date=/);
	await expect(page.locator('ol.week > li.picked')).toContainText('Dentist (Ari)');
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/calendar-old-week.png`, fullPage: true });
	await page.goBack();
	await page.waitForURL(/q=dentist/);
	await page.locator('a.back', { hasText: 'Calendar' }).click();
	await page.waitForURL(/\/planner\/calendar$/);
});
