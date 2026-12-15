import type { PageServerLoad } from './$types';
import type { LibraryItem } from '$lib/library';
import { db } from '$lib/server/db';
import { giftIdea, giftPerson } from '$lib/server/db/schema';
import { recipeIndex } from '$lib/server/domain/recipes';
import { listNotes, editedLabel } from '$lib/server/domain/notes';

export const load: PageServerLoad = () => {
	const database = db();
	const now = new Date();
	const notes = listNotes(database);
	const recipes = recipeIndex(database);
	const people = database.select({ id: giftPerson.id, name: giftPerson.name }).from(giftPerson).all();
	const ideas = database.select({ id: giftIdea.id, title: giftIdea.title, personId: giftIdea.personId, status: giftIdea.status }).from(giftIdea).all();
	const names = new Map(people.map((p) => [p.id, p.name]));
	const items: LibraryItem[] = [];
	for (const n of notes) {
		items.push({
			href: `/planner/notes/${n.id}`, kind: 'note', title: n.title || n.preview || 'Untitled note',
			subtitle: `Note · Edited ${editedLabel(n.updatedAt, now)}`, keywords: n.preview
		});
	}
	for (const r of recipes) {
		items.push({
			href: `/planner/recipes/${r.id}`, kind: 'cooking', title: r.title,
			subtitle: `Recipe · ${r.minutes ? r.minutes + ' min · ' : ''}Serves ${r.servings}`, keywords: r.ingredients.map((i) => i.raw).join(' ')
		});
	}
	for (const p of people) {
		items.push({ href: `/planner/gifts/${p.id}`, kind: 'gift', title: p.name, subtitle: 'Gifts', keywords: '' });
	}
	for (const i of ideas) {
		const name = names.get(i.personId) ?? '';
		items.push({
			href: `/planner/gifts/idea/${i.id}`, kind: 'gift', title: i.title,
			subtitle: `Gift · ${name}`, keywords: name
		});
	}
	return { items, recipes: recipes.length, notes: notes.length, people: people.length, ideas: ideas.filter((i) => i.status === 'idea').length };
};
