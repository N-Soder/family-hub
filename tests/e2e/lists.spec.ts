import { expect, test } from '@playwright/test';

// Lists and Tasks (ADR-39, ADR-40, ADR-43), phone-sized: each is its own tab; index rows open a
// list on its own page with a back link, or add to it from the row's +; New list is under ⋯;
// items are added from the list's last row; Coming up shows only when something is due. Notes and
// Gifts share the Notes tab, which reopens the side last used; Settings is the header's gear and
// Routines opens from Home.
const PIN = process.env.E2E_PIN ?? '246810';
const SHOTS = process.env.E2E_SHOTS;

test.use({ viewport: { width: 390, height: 844 } });

test('lists: tabs, index + add, list page, Coming up, Notes · Gifts switch', async ({ page }) => {
	const name = `Jobs ${Math.random().toString(36).slice(2, 6)}`;
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');

	// The index: switch, title, no Coming up while nothing is due, one row per list.
	const tabs = page.getByRole('navigation', { name: 'Planner', exact: true });
	const sides = page.getByRole('navigation', { name: 'Notes and gifts' });
	await expect(tabs.getByRole('link')).toHaveText(['Home', 'Lists', 'Tasks', 'Notes']);
	// Routines opens from Home, with a way back.
	await page.getByRole('link', { name: 'Routines' }).first().click();
	await page.waitForURL(/\/planner\/routines$/);
	await expect(tabs.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
	await page.locator('a.back', { hasText: 'Home' }).click();
	await page.waitForURL(/\/planner$/);
	// Settings is the gear in the header.
	await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click();
	await page.waitForURL(/\/planner\/settings$/);
	await tabs.getByRole('link', { name: 'Lists' }).click();
	await page.waitForURL(/\/planner\/lists$/);
	await expect(tabs.getByRole('link', { name: 'Lists' })).toHaveAttribute('aria-current', 'page');
	await expect(sides).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Lists', level: 1 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Coming up' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'All lists' })).toBeVisible();
	await expect(page.locator('.index a', { hasText: 'Shopping' })).toBeVisible();

	// The row's + adds to that list from the index; Enter adds and keeps the box open.
	const shopping = page.locator('.index a', { hasText: 'Shopping' });
	const before = (await shopping.locator('.n').count()) ? Number(await shopping.locator('.n').textContent()) : 0;
	await page.getByRole('button', { name: 'Add to Shopping' }).click();
	const quick = page.getByLabel('New item for Shopping');
	await expect(quick).toBeFocused();
	const milk = `Oat milk ${Math.random().toString(36).slice(2, 6)}`;
	await quick.fill(milk);
	await quick.press('Enter');
	await expect(shopping.locator('.n')).toHaveText(String(before + 1));
	await expect(quick).toHaveValue('');
	await expect(quick).toBeFocused();
	await page.getByRole('button', { name: 'Add to Shopping' }).click();
	await expect(quick).toHaveCount(0);
	await shopping.click();
	await expect(page.getByText(milk)).toBeVisible();
	await page.getByRole('button', { name: milk, exact: true }).click(); // shopping: the whole row ticks
	await page.goto('/planner/lists');

	// Old Coming up links land on the Tasks index.
	await page.goto('/planner/lists?view=coming');
	await expect(page).toHaveURL(/\/planner\/tasks$/);

	// Tasks is its own tab: to-do lists and Coming up (ADR-40, ADR-43).
	await tabs.getByRole('link', { name: 'Tasks' }).click();
	await page.waitForURL(/\/planner\/tasks$/);
	await expect(tabs.getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('heading', { name: 'Tasks', level: 1 })).toBeVisible();
	await expect(page.locator('.index a', { hasText: 'Shopping' })).toHaveCount(0);

	// ⋯ → New list opens the form (to-do by default here); a new list opens on its own page.
	await page.getByRole('button', { name: 'Tasks options' }).click();
	await page.getByRole('button', { name: 'New list' }).click();
	await page.getByPlaceholder('e.g. House jobs').fill(name);
	await expect(page.getByLabel('Kind')).toHaveValue('todo');
	await page.getByRole('button', { name: 'Create' }).click();
	await page.waitForURL(/\/planner\/tasks\?list=\d+$/);
	const listUrl = page.url();
	await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
	await expect(tabs.getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');

	// Add from the last row: Enter adds, clears the box and keeps the keyboard up.
	const add = page.getByLabel('New item');
	await add.fill('Fix the gate');
	await add.press('Enter');
	await expect(page.getByRole('link', { name: 'Fix the gate' })).toBeVisible();
	await expect(add).toHaveValue('');
	await expect(add).toBeFocused();
	await add.fill('Oil the hinges');
	await add.press('Enter');
	await expect(page.getByRole('link', { name: 'Oil the hinges' })).toBeVisible();

	// Flag one Now (edit mode), then the index shows it under Coming up.
	await page.getByRole('button', { name: 'List options' }).click();
	await page.getByRole('button', { name: 'Edit items' }).click();
	await page.getByRole('button', { name: 'Flag Fix the gate Now' }).click();
	await expect(page.getByRole('button', { name: 'Unflag Fix the gate Now' })).toBeVisible();
	await page.getByRole('button', { name: 'Done', exact: true }).click();
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/lists-list.png`, fullPage: true });

	await page.locator('a.back', { hasText: 'Tasks' }).click();
	await page.waitForURL(/\/planner\/tasks$/);
	const coming = page.locator('ul[aria-labelledby="h-coming"]');
	await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible();
	await expect(coming.getByText('Fix the gate')).toBeVisible();
	await expect(page.locator('.index a', { hasText: name })).toContainText('2');
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/lists-index.png`, fullPage: true });

	// Ticking it there empties Coming up, so the section goes.
	await coming.getByRole('button', { name: 'Mark Fix the gate done' }).click();
	await expect(page.getByRole('heading', { name: 'Coming up' })).toHaveCount(0);

	// The row opens the list. Just ticked, it stays in its row struck through; a tap puts it back
	// in the same place, and ticking it again leaves it there for the grace.
	await page.locator('.index a', { hasText: name }).click();
	await expect(page).toHaveURL(listUrl);
	const items = page.locator('ul.items').first();
	await expect(items.locator('li.done')).toContainText('Fix the gate');
	await expect(page.getByText(/^Ticked/)).toHaveCount(0);
	await page.getByRole('button', { name: 'Put Fix the gate back on the list' }).click();
	await expect(page.getByRole('button', { name: 'Mark Fix the gate done' })).toHaveAttribute('aria-pressed', 'false');
	await expect(items.locator('a.item')).toHaveText([/Fix the gate/, /Oil the hinges/]);
	await page.getByRole('button', { name: 'Mark Fix the gate done' }).click();
	await expect(page.getByRole('button', { name: 'Put Fix the gate back on the list' })).toHaveAttribute('aria-pressed', 'true');

	// A repeating item: "Mark done" on its page goes back to the whole list, with Undo.
	await page.getByRole('link', { name: 'Oil the hinges' }).click();
	await page.getByLabel('Repeat').selectOption('after');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Saved.')).toBeVisible();
	await page.getByRole('button', { name: 'Mark done', exact: true }).click();
	await page.waitForURL(/\/planner\/tasks\?list=\d+&done=\d+$/);
	await expect(page.getByRole('status')).toContainText('Oil the hinges: done. Next due');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('status')).toHaveText('Undone.');

	// The Notes tab: Notes · Gifts, and the tab reopens Gifts until Notes is used again.
	await tabs.getByRole('link', { name: 'Notes' }).click();
	await page.waitForURL('**/planner/notes');
	await sides.getByRole('link', { name: 'Gifts' }).click();
	await page.waitForURL('**/planner/gifts');
	await expect(sides.getByRole('link', { name: 'Gifts' })).toHaveAttribute('aria-current', 'page');
	await expect(tabs.getByRole('link', { name: 'Notes' })).toHaveAttribute('aria-current', 'page');
	await page.goto('/planner');
	await tabs.getByRole('link', { name: 'Notes' }).click();
	await page.waitForURL('**/planner/gifts');
	await page.reload();
	await expect(tabs.getByRole('link', { name: 'Notes' })).toHaveAttribute('href', '/planner/gifts');
	await sides.getByRole('link', { name: 'Notes' }).click();
	await page.waitForURL('**/planner/notes');

	// An old link to a to-do list on the Lists side moves to Tasks.
	await page.goto(listUrl.replace('/planner/tasks', '/planner/lists'));
	await expect(page).toHaveURL(listUrl);

	// Clean up: delete the list from its menu.
	await page.goto(listUrl);
	await page.getByRole('button', { name: 'List options' }).click();
	await page.locator('summary', { hasText: 'Delete list' }).click();
	await page.getByLabel(/and everything on it/).check();
	await page.getByRole('button', { name: 'Delete list' }).click();
	await page.waitForURL(/\/planner\/tasks$/);
	await expect(page.locator('.index a', { hasText: name })).toHaveCount(0);
});
