import { fail, type RequestEvent } from '@sveltejs/kit';
import { db } from './db';
import { publish } from './events';
import { mealForm, planMeal } from './domain/recipes';
import { parseForm } from './forms';

export const recipeChanged = () => publish({ type: 'change', memberId: null, reason: 'recipe' });

export async function schedule({ request }: RequestEvent) {
	const parsed = parseForm(mealForm, await request.formData());
	if (!parsed.success) return fail(400, { error: 'Choose a date, then select a recipe or type a name.' });
	const error = planMeal(db(), parsed.data);
	if (error) return fail(409, { error });
	recipeChanged();
	return { planned: parsed.data.date };
}
