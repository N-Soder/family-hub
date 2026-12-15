import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryRows, recentPaths, rememberOpened, type LibraryItem } from '../../src/lib/library';

const items: LibraryItem[] = [
	{ href: '/planner/notes/1', kind: 'note', title: 'Camping', subtitle: 'Note', keywords: 'Pack a tent' },
	{ href: '/planner/gifts/2', kind: 'gift', title: 'Sam', subtitle: 'Gifts', keywords: '' },
	{ href: '/planner/gifts/idea/3', kind: 'gift', title: 'Green hat', subtitle: 'Gift · Sam', keywords: 'Sam' }
];

describe('Library', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('matches every word across titles, previews and recipient names', () => {
		expect(libraryRows(items, ' TENT  camp ', [])).toEqual([items[0]]);
		expect(libraryRows(items, 'sam', [])).toEqual(items.slice(1));
		expect(libraryRows(items, 'Sam Hat', [])).toEqual([items[2]]);
		expect(libraryRows(items, 'missing', [items[0].href])).toEqual([]);
	});

	it('remembers detail paths once, newest first, skipping removed items and corrupted storage', () => {
		let stored = 'broken';
		vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_: string, value: string) => (stored = value) });
		expect(recentPaths()).toEqual([]);
		for (const item of items) rememberOpened(item.href);
		rememberOpened('/planner/notes/90');
		rememberOpened(items[0].href);
		rememberOpened('/planner/gifts');
		expect(recentPaths()).toHaveLength(4);
		expect(libraryRows(items, ' ', recentPaths())).toEqual([items[0], items[2], items[1]]);
	});

	it('works without browser storage', () => {
		rememberOpened(items[0].href);
		expect(recentPaths()).toEqual([]);
	});
});
