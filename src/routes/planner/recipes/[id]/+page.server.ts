import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { list, recipe } from '$lib/server/db/schema';
import { env } from '$lib/server/env';
import { localToday } from '$lib/server/domain/lists';
import { getRecipe, positiveId, recipeForm, saveRecipe, sendMissing, servingCount, shoppingForm } from '$lib/server/domain/recipes';
import { importRecipe, importUrl } from '$lib/server/recipe-import';
import { parseForm } from '$lib/server/forms';
import { recipeChanged, schedule } from '$lib/server/meals';
import { publish } from '$lib/server/events';

function recipeId(raw: string) {
	const id = positiveId.safeParse(raw);
	if (!id.success || String(id.data) !== raw) error(404, 'Recipe not found.');
	return id.data;
}

export const load: PageServerLoad = ({ params, url }) => {
	const r = params.id === 'new' ? null : getRecipe(db(), recipeId(params.id));
	if (r === undefined) error(404, 'Recipe not found.');
	const count = servingCount.safeParse(url.searchParams.get('serves'));
	return {
		recipe: r, editing: !r || url.searchParams.has('edit'), today: localToday(new Date(), env().TZ_HOUSEHOLD),
		servings: count.success ? count.data : r?.servings ?? 4, token: randomUUID(),
		lists: db().select({ id: list.id, name: list.name }).from(list).where(eq(list.kind, 'grocery')).orderBy(list.sort).all()
	};
};

export const actions: Actions = {
	importRecipe: async ({ request, params }) => {
		const url = importUrl.safeParse((await request.formData()).get('url'));
		if (params.id !== 'new' || !url.success) return fail(400, { importError: 'Use a public HTTPS recipe link.' });
		try {
			const draft = await importRecipe(url.data);
			if (draft) return { draft };
		} catch {
			return fail(422, { importError: 'Could not read this site. Paste the ingredients and steps below.' });
		}
		return fail(422, { importError: 'No recipe data found. Paste the ingredients and steps below.' });
	},
	save: async ({ request, params }) => {
		const fields = await request.formData();
		const parsed = parseForm(recipeForm, fields);
		if (!parsed.success) {
			const issue = parsed.error.issues[0];
			return fail(400, { error: `${String(issue.path[0])} — ${issue.message}` });
		}
		const version = positiveId.safeParse(fields.get('version'));
		if (params.id !== 'new' && !version.success) return fail(400, { error: 'Missing recipe version.' });
		const id = saveRecipe(db(), parsed.data, params.id !== 'new' && version.success ? { id: recipeId(params.id), version: version.data } : undefined);
		if (!id) return fail(409, { error: 'This recipe changed. Copy your edits before reloading.' });
		recipeChanged();
		redirect(303, `/planner/recipes/${id}`);
	},
	remove: async ({ request, params }) => {
		const version = positiveId.safeParse((await request.formData()).get('version'));
		if (!version.success || !db().delete(recipe).where(and(eq(recipe.id, recipeId(params.id)), eq(recipe.version, version.data))).run().changes)
			return fail(409, { error: 'Recipe changed. Reload before deleting.' });
		recipeChanged();
		redirect(303, '/planner/recipes');
	},
	send: async ({ request, params }) => {
		const parsed = parseForm(shoppingForm, await request.formData(), ['have']);
		if (!parsed.success) return fail(400, { error: 'Check your servings, ingredients and list.' });
		const result = sendMissing(db(), recipeId(params.id), parsed.data);
		if (!result.counts) return fail(409, { error: result.error });
		publish({ type: 'change', memberId: null, reason: 'list' });
		return { sent: result };
	},
	schedule
};
