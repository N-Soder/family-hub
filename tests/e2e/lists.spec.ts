import { expect, test } from '@playwright/test';

// Lists and Tasks (ADR-40, ADR-43, ADR-44), phone-sized: each is its own tab and opens straight
// into its first list, add box on top; the title switches lists, makes new ones and picks which
// opens first; due and Now items lead the list. Notes and
// Gifts share the Notes tab, which reopens the side last used; Settings is the header's gear and
// Routines opens from Home.
const PIN = process.env.E2E_PIN ?? '246810';
const SHOTS = process.env.E2E_SHOTS;

test.use({ viewport: { width: 390, height: 844 } });

test('lists: tabs open the first list, add on top, switcher, Notes · Gifts switch', async ({ page }) => {
	const name = `Jobs ${Math.random().toString(36).slice(2, 6)}`;
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');

	// Five tabs; Routines from Home and Settings from the gear.
	const tabs = page.getByRole('navigation', { name: 'Planner', exact: true });
	const sides = page.getByRole('navigation', { name: 'Notes and gifts' });
	await expect(tabs.getByRole('link')).toHaveText(['Home', 'Calendar', 'Lists', 'Tasks', 'Notes']);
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

	// The Lists tab opens straight into its first list (ADR-44): no index, the add box on top.
	await expect(page.getByRole('heading', { name: 'Shopping', level: 1 })).toBeVisible();
	const items = page.locator('ul.items').first();
	await expect(items.locator('li').first()).toHaveClass(/add-row/);
	const milk = `Oat milk ${Math.random().toString(36).slice(2, 6)}`;
	const add = page.getByLabel('New item');
	await add.fill(milk);
	await add.press('Enter');
	await expect(page.getByRole('button', { name: milk, exact: true })).toBeVisible();
	await expect(add).toHaveValue('');
	await expect(add).toBeFocused();
	await page.getByRole('button', { name: milk, exact: true }).click(); // shopping: the whole row ticks

	// The title switches lists and holds New list; Open first changes what the tab opens.
	const camping = `Camping ${Math.random().toString(36).slice(2, 6)}`;
	await page.getByRole('button', { name: 'Shopping', exact: true }).click();
	const switcher = page.getByRole('list', { name: 'Lists: lists' });
	await switcher.getByRole('button', { name: 'New list' }).click();
	await page.getByPlaceholder('e.g. Bunnings').fill(camping);
	await page.getByRole('button', { name: 'Create' }).click();
	await page.waitForURL(/\/planner\/lists\?list=\d+$/);
	const campingUrl = page.url();
	await expect(page.getByRole('heading', { name: camping, level: 1 })).toBeVisible();
	await tabs.getByRole('link', { name: 'Lists' }).click();
	await expect(page.getByRole('heading', { name: 'Shopping', level: 1 })).toBeVisible();
	await page.getByRole('button', { name: 'Shopping', exact: true }).click();
	await expect(switcher.getByText('opens first')).toBeVisible();
	await switcher.getByRole('button', { name: `Open ${camping} first` }).click();
	await expect(page.getByRole('status')).toHaveText('This list now opens first.');
	await page.goto('/planner/lists');
	await expect(page.getByRole('heading', { name: camping, level: 1 })).toBeVisible();
	await page.getByRole('button', { name: camping, exact: true }).click();
	await switcher.getByRole('button', { name: 'Open Shopping first' }).click();
	await expect(page.getByRole('status')).toHaveText('This list now opens first.');
	await page.goto(campingUrl);
	await page.getByRole('button', { name: 'List options' }).click();
	await page.locator('summary', { hasText: 'Delete list' }).click();
	await page.getByLabel(/and everything on it/).check();
	await page.getByRole('button', { name: 'Delete list' }).click();
	await page.waitForURL(/\/planner\/lists$/);
	await expect(page.getByRole('heading', { name: 'Shopping', level: 1 })).toBeVisible();

	// Old Coming up links land on the Tasks tab.
	await page.goto('/planner/lists?view=coming');
	await expect(page).toHaveURL(/\/planner\/tasks$/);
	await expect(tabs.getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');

	// No to-do list yet: the Tasks tab offers to make one (to-do by default); it opens on its own page.
	await expect(page.getByRole('heading', { name: 'Tasks', level: 1 })).toBeVisible();
	await page.getByPlaceholder('e.g. House jobs').fill(name);
	await expect(page.getByLabel('Kind')).toHaveValue('todo');
	await page.getByRole('button', { name: 'Create' }).click();
	await page.waitForURL(/\/planner\/tasks\?list=\d+$/);
	const listUrl = page.url();
	await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
	await expect(tabs.getByRole('link', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page');

	// Add from the top row: Enter adds, clears the box and keeps the keyboard up.
	const task = page.getByLabel('New item');
	await task.fill('Fix the gate');
	await task.press('Enter');
	await expect(page.getByRole('link', { name: 'Fix the gate' })).toBeVisible();
	await expect(task).toHaveValue('');
	await expect(task).toBeFocused();
	await task.fill('Oil the hinges');
	await task.press('Enter');
	await expect(page.getByRole('link', { name: 'Oil the hinges' })).toBeVisible();

	// Flag the second one Now (edit mode): it moves to the top of the list.
	await page.getByRole('button', { name: 'List options' }).click();
	await page.getByRole('button', { name: 'Edit items' }).click();
	await page.getByRole('button', { name: 'Flag Oil the hinges Now' }).click();
	await expect(page.getByRole('button', { name: 'Unflag Oil the hinges Now' })).toBeVisible();
	await page.getByRole('button', { name: 'Done', exact: true }).click();
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/lists-list.png`, fullPage: true });

	// The Tasks tab opens this list, flagged item first.
	await tabs.getByRole('link', { name: 'Home' }).click();
	await tabs.getByRole('link', { name: 'Tasks' }).click();
	await page.waitForURL(/\/planner\/tasks$/);
	await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
	await expect(items.locator('a.item')).toHaveText([/Oil the hinges/, /Fix the gate/]);

	// Just ticked, a one-off stays in its row struck through; a tap puts it back in the same
	// place, and ticking it again leaves it there for the grace.
	await page.getByRole('button', { name: 'Mark Fix the gate done' }).click();
	await expect(items.locator('li.done')).toContainText('Fix the gate');
	await expect(page.getByText(/^Ticked/)).toHaveCount(0);
	await page.getByRole('button', { name: 'Put Fix the gate back on the list' }).click();
	await expect(page.getByRole('button', { name: 'Mark Fix the gate done' })).toHaveAttribute('aria-pressed', 'false');
	await expect(items.locator('a.item')).toHaveText([/Oil the hinges/, /Fix the gate/]);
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
	await expect(page.getByRole('heading', { name: 'Tasks', level: 1 })).toBeVisible();
});
