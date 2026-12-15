import { randomUUID } from 'node:crypto';
import { eq, asc } from 'drizzle-orm';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { recipe, meal } from '$lib/server/db/schema';
import { env } from '$lib/server/env';
import { calendarQuery, monthPage, weekPage } from '$lib/server/domain/calendar-page';
import { positiveId } from '$lib/server/domain/recipes';
import { recipeChanged, schedule } from '$lib/server/meals';

// Feed events stay read-only. Dated meals are local to the Planner.
export const load: PageServerLoad = ({ url }) => {
	const { view, date, step } = calendarQuery.parse(Object.fromEntries(url.searchParams));
	const opts = { dir: env().CALENDAR_DIR, tz: env().TZ_HOUSEHOLD, date };
	const recipes = db().select({ id: recipe.id, title: recipe.title }).from(recipe).orderBy(asc(recipe.title)).all();
	const calendar = view === 'month' ? { view: 'month' as const, month: monthPage(db(), opts) } : { view: 'week' as const, week: weekPage(db(), opts), stepped: step === '1' };
	return { ...calendar, recipes, token: randomUUID() };
};

export const actions: Actions = {
	schedule,
	removeMeal: async ({ request }) => {
		const id = positiveId.safeParse((await request.formData()).get('id'));
		if (!id.success) return fail(400, { error: 'Invalid meal.' });
		db().delete(meal).where(eq(meal.id, id.data)).run();
		recipeChanged();
		return { removed: true };
	}
};
