import { beforeAll, describe, expect, it } from 'vitest';
import { setDb, type DB } from '../../src/lib/server/db';
import { seededDb } from '../helpers';
import { addItem, allLists, createList } from '../../src/lib/server/domain/lists';
import { itemPage, listsLoad } from '../../src/lib/server/lists-page';

// From tablet width a tapped item opens beside its list (`&item=<id>`); the item's own page
// (`/planner/lists/item/<id>`) loads the same data.
let db: DB;
beforeAll(async () => {
	db = await seededDb();
	setDb(db);
});

const load = (side: 'lists' | 'tasks', search: string) => listsLoad(side)({ url: new URL(`http://localhost/planner/${side}${search}`) });

describe('Lists and Tasks: the item beside the list', () => {
	it('loads no item without `item`, and the item with it', () => {
		const shopping = allLists(db).find((l) => l.name === 'Shopping')!;
		const milk = addItem(db, shopping.id, 'Oat milk').itemId;
		expect(load('lists', '').item).toBeNull();
		const page = load('lists', `?item=${milk}`);
		expect(page.detail?.list.id).toBe(shopping.id);
		expect(page.item?.item.title).toBe('Oat milk');
		expect(page.item?.list.id).toBe(shopping.id);
		expect(page.item).toEqual(itemPage(milk, false));
	});

	it('shows the list alone when the item has gone or the id is junk', () => {
		const jobs = createList(db, { name: 'Shed jobs', kind: 'todo', icon: 'home' });
		expect(load('tasks', `?list=${jobs}&item=999999`).item).toBeNull();
		expect(load('tasks', `?list=${jobs}&item=abc`).item).toBeNull();
	});

	it('the item page knows a new suggestion and its repeat stats', () => {
		const jobs = createList(db, { name: 'Yard jobs', kind: 'todo', icon: 'home' });
		const rake = addItem(db, jobs, 'Rake the leaves').itemId;
		const p = itemPage(rake, true)!;
		expect(p.isNew).toBe(true);
		expect(p.stats).toBeNull();
		expect(p.log).toEqual([]);
		expect(itemPage(999999, false)).toBeNull();
	});
});
