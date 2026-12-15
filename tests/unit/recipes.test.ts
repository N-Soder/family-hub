import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { openDb } from '../../src/lib/server/db';
import { listItem, recipe } from '../../src/lib/server/db/schema';
import { createList, addItem, setItemDone } from '../../src/lib/server/domain/lists';
import { getRecipe, mealForm, planMeal, plannedMeals, recipeForm, saveRecipe, sendMissing } from '../../src/lib/server/domain/recipes';
import { matchesIngredients, parseIngredient, scaleIngredient } from '../../src/lib/recipes';
import { extractRecipe, importUrl, publicAddress } from '../../src/lib/server/recipe-import';
import { monthPage, weekPage } from '../../src/lib/server/domain/calendar-page';
import { homeView } from '../../src/lib/server/domain/home';

const input = {
	title: 'Lemon spaghetti', ingredients: '400g spaghetti\r\n2 lemons\n\n½ cup parmesan', method: 'Cook.\nToss.',
	servings: '4', minutes: '', notes: '', source: ''
};
const parsed = recipeForm.parse(input);

describe('Recipe quantities and filters', () => {
	it('preserves raw text and scales leading quantities only', () => {
		expect(parsed.ingredients[0]).toEqual({ raw: '400g spaghetti', quantity: 400, unit: 'g', name: 'spaghetti' });
		expect(parsed.ingredients.map((i) => scaleIngredient(i, 4, 2))).toEqual(['200 g spaghetti', '1 lemon', '¼ cup parmesan']);
		const scale = (line: string) => scaleIngredient(parseIngredient(line), 4, 8);
		expect(scale('1 1/2 cups milk')).toBe('3 cups milk');
		expect(scale('1½ cups milk')).toBe('3 cups milk');
		expect(scale('1/3 tsp salt')).toBe('⅔ tsp salt');
		expect(scale('0.5 kg flour')).toBe('1 kg flour');
		for (const text of ['Salt to taste', '1–2 eggs', '2 to 3 limes', '1/0 cup flour', '50g–100g cheese'])
			expect(scale(text)).toBe(text);
	});
	it('requires all selected ingredients and ignores title matches', () => {
		expect(matchesIngredients(parsed.ingredients, ['LEMON', 'parmesan'])).toBe(true);
		expect(matchesIngredients(parsed.ingredients, ['lemon', 'onion'])).toBe(false);
		expect(matchesIngredients([parseIngredient('1 lemon')], ['lemons'])).toBe(true);
	});
	it('rejects empty recipes, unsafe links and invalid amounts', () => {
		for (const bad of [{ ingredients: '  ' }, { servings: '0' }, { source: 'javascript:alert(1)' }, { method: '' }])
			expect(recipeForm.safeParse({ ...input, ...bad }).success).toBe(false);
	});
});

describe('Send missing to Shopping', () => {
	it('sends unchecked scaled items, skips open matches, reopens purchased ones and protects against a repeated POST', () => {
		const db = openDb(':memory:');
		const id = saveRecipe(db, parsed)!;
		const listId = createList(db, { name: 'Market', kind: 'grocery', icon: 'cart' });
		const cheese = addItem(db, listId, '¼ cup parmesan').itemId;
		setItemDone(db, cheese, true, 'planner');
		addItem(db, listId, '200 g spaghetti');
		const send = { version: 1, servings: 2, have: [1], listId, token: randomUUID() };
		expect(sendMissing(db, id, send).counts).toEqual({ added: 0, exists: 1, unticked: 1 });
		setItemDone(db, cheese, true, 'planner');
		expect(sendMissing(db, id, send).error).toMatch(/Already/);
		expect(db.select().from(listItem).where(eq(listItem.id, cheese)).get()?.doneAt).toBeTruthy();
		expect(db.select().from(listItem).all()).toHaveLength(2);
		expect(sendMissing(db, id, { ...send, token: randomUUID(), have: [0, 2] }).counts?.added).toBe(1);
	});
	it('rejects stale selection, invalid indexes, non-shopping lists and an empty send', () => {
		const db = openDb(':memory:');
		const id = saveRecipe(db, parsed)!;
		const listId = createList(db, { name: 'Market', kind: 'grocery', icon: 'cart' });
		const tasks = createList(db, { name: 'Jobs', kind: 'todo', icon: 'check' });
		const send = { version: 1, servings: 2, have: [], listId, token: randomUUID() };
		for (const bad of [{ version: 2 }, { have: [3] }, { listId: tasks }, { have: [0, 1, 2] }])
			expect(sendMissing(db, id, { ...send, ...bad }).error).toBeTruthy();
		expect(db.select().from(listItem).all()).toHaveLength(0);
	});
});

it('multiple date-only meals appear on Home, week and month without an external feed', () => {
	const db = openDb(':memory:');
	const id = saveRecipe(db, parsed)!;
	const date = '2026-12-15';
	const opts = { now: new Date('2026-12-14T22:00:00Z'), tz: 'Pacific/Auckland' };
	const linked = mealForm.parse({ date, token: randomUUID(), recipeId: id, servings: '6' });
	planMeal(db, linked);
	planMeal(db, linked);
	planMeal(db, mealForm.parse({ date, token: randomUUID(), recipeId: '', title: 'Leftovers' }));
	const meals = plannedMeals(db, date);
	expect(meals).toHaveLength(2);
	expect(meals[0]).toMatchObject({ title: input.title, servings: 6 });
	expect(weekPage(db, opts).days.find((day) => day.today)?.meals).toEqual(meals);
	expect(monthPage(db, opts).day.meals).toEqual(meals);
	expect(homeView(db, opts).meals).toEqual(meals);
	expect(mealForm.safeParse({ ...linked, date: '2026-02-30' }).success).toBe(false);
	expect(saveRecipe(db, { ...parsed, title: 'Pasta' }, { id, version: 1 })).toBe(id);
	expect(saveRecipe(db, parsed, { id, version: 1 })).toBeUndefined();
	expect(getRecipe(db, id)?.title).toBe('Pasta');
	db.delete(recipe).where(eq(recipe.id, id)).run();
	expect(plannedMeals(db, date)[0]).toMatchObject({ title: 'Pasta', recipeId: null });
});

describe('Import public recipe pages', () => {
	it('reads a recipe graph, decodes text and flattens instruction sections', () => {
		const graph = { '@graph': [{ '@type': ['Recipe'], name: 'Rice &amp; beans', totalTime: 'PT1H5M', recipeYield: ['Serves 6'],
			recipeIngredient: ['1 cup rice', '2 cans beans'],
			recipeInstructions: [{ '@type': 'HowToSection', itemListElement: [{ text: 'Cook rice.' }, { text: 'Add beans.' }] }]
		}] };
		expect(extractRecipe(`<script type="application/ld+json">bad</script><script type="application/ld+json">${JSON.stringify(graph)}</script>`))
			.toEqual({ title: 'Rice & beans', minutes: 65, servings: 6, ingredients: '1 cup rice\n2 cans beans', method: 'Cook rice.\nAdd beans.' });
		expect(extractRecipe('<h1>Ordinary page</h1>')).toBeNull();
	});
	it('limits import destinations to public HTTPS', () => {
		for (const url of ['invalid link', 'file:///tmp/x', 'https://localhost', 'https://user@site.test', 'http://site.test', 'https://site.test:3000'])
			expect(importUrl.safeParse(url).success).toBe(false);
		for (const address of ['127.0.0.1', '10.0.0.1', '192.168.0.1', '169.254.0.1', '::1']) expect(publicAddress(address)).toBe(false);
	});
});
