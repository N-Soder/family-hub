import { expect, test } from '@playwright/test';
import { STAR_COLOURS, starLabel } from '../../src/lib/star-colour';

// Kid view on a tablet (ADR-27): tap ticks and saves, a long press ticks before the lift, a quick tap on a done card does not untick,
// a hold does; the tablet stays in kid view until a grown-up holds the exit button.
const PIN = process.env.E2E_PIN ?? '246810';

test.use({ viewport: { width: 834, height: 1194 }, hasTouch: true });

test('kid view: tap to tick, hold to undo, hold to leave', async ({ page }) => {
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');

	await page.goto('/planner/kids');
	const card = page.locator('.step').first();
	await expect(card).toBeVisible();
	// ADR-57: on the iPad the cards fill the screen down to the bottom edge, with no scrolling.
	const fill = await page.evaluate(() => {
		const last = [...document.querySelectorAll('.step')].at(-1)!.getBoundingClientRect();
		return { gap: innerHeight - last.bottom, scrolls: document.documentElement.scrollHeight > innerHeight };
	});
	expect(fill.scrolls).toBe(false);
	expect(fill.gap).toBeLessThan(40);
	// ADR-55: no pinch or double-tap zoom anywhere on the kid view.
	await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /user-scalable=no/);
	expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe('pan-x pan-y');
	// Start from not done (an earlier run may have ticked it).
	if ((await card.getAttribute('aria-pressed')) === 'true') {
		await card.focus();
		await page.keyboard.press('Enter');
		await expect(card).toHaveAttribute('aria-pressed', 'false');
		await page.waitForTimeout(800);
	}

	await card.tap();
	await expect(card).toHaveAttribute('aria-pressed', 'true');
	await page.waitForTimeout(800); // past the per-card lock
	await page.reload();
	await expect(card).toHaveAttribute('aria-pressed', 'true'); // saved

	await card.tap(); // a quick tap on a done card only shows the hint
	await expect(page.getByText('Hold to undo')).toBeVisible();
	await expect(card).toHaveAttribute('aria-pressed', 'true');

	const box = (await card.boundingBox())!;
	await page.waitForTimeout(800);
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(1100);
	await page.mouse.up();
	await expect(card).toHaveAttribute('aria-pressed', 'false');

	// A long press ticks while the finger is still down (no need to lift).
	await page.waitForTimeout(800);
	await page.mouse.down();
	await expect(card).toHaveAttribute('aria-pressed', 'true');
	await page.mouse.up();

	// The tablet now reopens in kid view…
	await page.goto('/planner/lists');
	await page.waitForURL('**/planner/kids');
	// …until a grown-up holds the exit button.
	// ADR-56: it sits in the top bar, not over the cards.
	await expect(page.locator('header.top').getByRole('button', { name: /Grown-ups/ })).toBeVisible();
	const exit = (await page.getByRole('button', { name: /Grown-ups/ }).boundingBox())!;
	await page.mouse.move(exit.x + 10, exit.y + 10);
	await page.mouse.down();
	await page.waitForTimeout(2300);
	await page.mouse.up();
	await page.waitForURL(/\/planner\/routines$/); // back to Routines, where the kid view opens from
	await page.goto('/planner/lists');
	await expect(page).toHaveURL(/\/planner\/lists$/);
});

const SUN = 'rgb(244, 167, 44)';

test('kid view: a finished routine stays finished, and its "All done!" star keeps one colour', async ({ page }) => {
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');
	await page.goto('/planner/kids');

	const cards = page.locator('.step');
	await expect(cards.first()).toBeVisible();
	// The last tick's request, to replay as an untick below.
	let ticked = '';
	page.on('request', (r) => {
		if (r.method() === 'POST' && r.url().includes('?/toggle')) ticked = r.postData() ?? '';
	});
	const n = await cards.count();
	for (let i = 0; i < n; i++) {
		if ((await cards.nth(i).getAttribute('aria-pressed')) === 'true') continue;
		await cards.nth(i).focus();
		await page.keyboard.press('Enter');
		await page.waitForTimeout(800); // past the per-card lock
	}

	const star = page.locator('.party .big');
	// The flood plays even with Reduce Motion on (ADR-48).
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(star).toBeVisible();
	const colourOf = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).color);
	const colour = await colourOf('.party .big svg');
	// ADR-48: a 300 px star, and the flood before it is the same colour.
	await expect(page.locator('.party .big svg')).toHaveAttribute('width', '300');
	expect(await page.locator('.party .flood').evaluate((el) => getComputedStyle(el).animationName)).toContain('flood');
	expect(await page.locator('.party .flood').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(colour);
	// ADR-61: the everyday colour and name ("Blue Aqua") under the star, and again
	// by "All done!" once it closes.
	const name = (await page.locator('.party .cname').textContent())!;
	expect(STAR_COLOURS.map(starLabel)).toContain(name);

	// Tap it away (past the guard against a stray tap).
	await page.waitForTimeout(1700);
	await page.locator('.party').click();
	await expect(star).toBeHidden();
	expect(await colourOf('.finished .small-star svg')).toBe(colour);
	await expect(page.locator('.finished .cname-small')).toHaveText(name);
	await expect.poll(() => colourOf('.stars .star.lit svg')).toBe(SUN); // ADR-50: the row stays yellow

	// Neither a hold nor the keyboard unticks it now, so the star cannot be earned twice.
	const card = cards.last();
	await expect(card).toHaveAttribute('aria-disabled', 'true');
	await card.scrollIntoViewIfNeeded();
	const box = (await card.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.waitForTimeout(1200);
	await page.mouse.up();
	await card.focus();
	await page.keyboard.press('Enter');
	await expect(card).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByText('Hold to undo')).toBeHidden();
	await expect(star).toBeHidden();

	// Nor does a tablet that is behind: the server leaves a finished routine alone.
	const stepId = /name="stepId"\s+(\d+)/.exec(ticked)?.[1];
	expect(stepId).toBeTruthy();
	const answer = await page.evaluate(async (id) => {
		const form = new FormData();
		form.set('stepId', id);
		form.set('done', '0');
		const res = await fetch('?/toggle', { method: 'POST', body: form, headers: { 'x-sveltekit-action': 'true' } });
		return ((await res.json()) as { type: string }).type;
	}, stepId!);
	expect(answer).toBe('success');

	// Reloading shows it still finished, in the same colour.
	await page.reload();
	await expect(page.locator('.step[aria-pressed="true"]')).toHaveCount(n);
	await expect.poll(() => colourOf('.finished .small-star svg')).toBe(colour);
	await expect.poll(() => colourOf('.stars .star.lit svg')).toBe(SUN); // ADR-50: the row stays yellow
});

// The iPad in Safari, on its side: the toolbars leave little height under the header (ADR-57).
test('kid view: an iPad on its side keeps several columns and fits without scrolling', async ({ browser }) => {
	const page = await browser.newPage({ viewport: { width: 1080, height: 700 }, hasTouch: true });
	await page.goto('/planner/login');
	await page.getByLabel('PIN').fill(PIN);
	await page.getByRole('button', { name: 'Unlock' }).click();
	await page.waitForURL('**/planner');
	await page.goto('/planner/kids');
	await expect(page.locator('.step').first()).toBeVisible();
	const columns = () => page.locator('.grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
	await expect.poll(columns).toBeGreaterThanOrEqual(3);
	// …and the rows shrink a little so all six fit without scrolling.
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
	// The finished banner can shorten the cards. The picture still gets over half the height.
	const pictureShare = () => page.locator('.step').first().evaluate((card) =>
		card.querySelector('.icon svg')!.getBoundingClientRect().height / card.getBoundingClientRect().height
	);
	await expect.poll(pictureShare).toBeGreaterThan(0.5);
	await page.close();
});
