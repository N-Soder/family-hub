import { and, asc, between, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db';
import { recipe, meal, recipeSend, list } from '../db/schema';
import { lines, maxServings, parseIngredient, scaleIngredient } from '../../recipes';
import { addItem } from './lists';

export const positiveId = z.coerce.number().int().positive();
export const servingCount = positiveId.max(maxServings);
const title = z.string().trim().min(1, 'Give it a name').max(80);
const multiline = z.string().trim().min(1, 'Add at least one line').max(16000)
	.transform((s) => lines(s).join('\n'));

export const recipeForm = z.object({
	title, servings: servingCount,
	minutes: z.union([z.literal('').transform(() => null), positiveId.max(10080)]),
	ingredients: multiline.refine((s) => lines(s).length <= 100 && lines(s).every((line) => line.length <= 80),
		'Use up to 100 ingredients, each at most 80 characters').transform((s) => lines(s).map(parseIngredient)),
	method: multiline,
	notes: z.string().trim().max(4000),
	source: z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(2000)]),
	favourite: z.literal('on').optional().transform((v) => !!v)
});

export const shoppingForm = z.object({
	listId: positiveId, version: positiveId, servings: servingCount, token: z.uuid(),
	have: z.array(z.coerce.number().int().min(0)).max(100)
});

export const mealForm = z.object({
	date: z.iso.date(), token: z.uuid(),
	recipeId: z.union([z.literal(''), positiveId]),
	title: z.string().trim().max(80).default(''),
	servings: servingCount.optional()
}).refine((m) => m.recipeId || m.title, 'Choose a recipe or name the meal');

export const getRecipe = (db: DB, id: number) => db.select().from(recipe).where(eq(recipe.id, id)).get();

export const recipeIndex = (db: DB) => db.select({
	id: recipe.id, title: recipe.title, ingredients: recipe.ingredients, servings: recipe.servings,
	minutes: recipe.minutes, favourite: recipe.favourite
}).from(recipe).orderBy(desc(recipe.favourite), asc(recipe.title)).all();

export function saveRecipe(db: DB, values: z.output<typeof recipeForm>, edit?: { id: number; version: number }) {
	if (!edit) return db.insert(recipe).values(values).returning().get().id;
	return db.transaction((tx) => {
		const saved = tx.update(recipe).set({ ...values, version: edit.version + 1 })
			.where(and(eq(recipe.id, edit.id), eq(recipe.version, edit.version))).returning().get();
		if (saved) tx.update(meal).set({ title: saved.title }).where(eq(meal.recipeId, saved.id)).run();
		return saved?.id;
	});
}

export function sendMissing(db: DB, id: number, input: z.output<typeof shoppingForm>) {
	return db.transaction((tx) => {
		const r = tx.select().from(recipe).where(eq(recipe.id, id)).get();
		if (!r || r.version !== input.version) return { error: 'Recipe changed. Reload before sending.' };
		const target = tx.select().from(list).where(and(eq(list.id, input.listId), eq(list.kind, 'grocery'))).get();
		if (!target) return { error: 'Choose a shopping list.' };
		const ingredients = r.ingredients;
		if (input.have.some((i) => i >= ingredients.length)) return { error: 'Check your selection.' };
		const missing = ingredients.filter((_, i) => !input.have.includes(i))
			.map((line) => scaleIngredient(line, r.servings, input.servings));
		if (!missing.length) return { error: 'You have everything.' };
		if (missing.some((line) => line.length > 80)) return { error: 'A scaled item exceeds 80 characters. Shorten it before sending.' };
		if (!tx.insert(recipeSend).values({ token: input.token, recipeId: id }).onConflictDoNothing().run().changes)
			return { error: 'Already sent. Check your shopping list.' };
		const counts = { added: 0, exists: 0, unticked: 0 };
		for (const line of missing) counts[addItem(tx, target.id, line).status]++;
		return { counts, name: target.name, id: target.id };
	});
}

export function planMeal(db: DB, input: z.output<typeof mealForm>) {
	const linked = input.recipeId ? getRecipe(db, input.recipeId) : null;
	if (input.recipeId && !linked) return 'Recipe no longer available.';
	db.insert(meal).values({
		date: input.date, token: input.token, title: linked?.title ?? input.title,
		recipeId: linked?.id ?? null, servings: linked ? input.servings ?? linked.servings : null
	}).onConflictDoNothing().run();
}

export type Meal = Omit<typeof meal.$inferSelect, 'token'>;
export function plannedMeals(db: DB, from: string, to = from) {
	return db.select({
		id: meal.id, date: meal.date, title: meal.title, recipeId: meal.recipeId, servings: meal.servings
	}).from(meal).where(between(meal.date, from, to)).orderBy(meal.date, meal.id).all();
}
