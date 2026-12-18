import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NO_REPEAT, STAR_COLOURS, starColourFor, starLabel } from '../../src/lib/star-colour';

const fakeStore = () => {
	const m = new Map<string, string>();
	return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('star colour', () => {
	it('keeps the colour of a routine that is undone and finished again', () => {
		const store = fakeStore();
		const first = starColourFor(store, 1, 10);
		starColourFor(store, 1, 11);
		starColourFor(store, 1, 12);
		for (let i = 0; i < 20; i++) expect(starColourFor(store, 1, 10)).toBe(first);
	});

	it(`never repeats one of the child's last ${NO_REPEAT} colours, and still uses all of them`, () => {
		const store = fakeStore();
		const seen = Array.from({ length: 400 }, (_, i) => starColourFor(store, 2, i + 1));
		seen.forEach((c, i) => expect(seen.slice(Math.max(0, i - NO_REPEAT), i)).not.toContain(c));
		expect(new Set(seen).size).toBe(STAR_COLOURS.length);
	});

	it('tracks each child on their own', () => {
		const store = fakeStore();
		expect(starColourFor(store, 3, 1, () => 0)).toBe(STAR_COLOURS[0]);
		expect(starColourFor(store, 4, 2, () => 0)).toBe(STAR_COLOURS[0]);
		expect(starColourFor(store, 3, 3, () => 0)).toBe(STAR_COLOURS[1]);
	});

	it('picks afresh over unreadable storage', () => {
		const store = fakeStore();
		store.setItem('fh-star-5', '{oops');
		expect(STAR_COLOURS).toContain(starColourFor(store, 5, 1));
		store.setItem('fh-star-6', JSON.stringify([null, { id: 1, colour: 'beige' }]));
		expect(STAR_COLOURS).toContain(starColourFor(store, 6, 1));
	});

	it('holds the colours for the page when storage is blocked', () => {
		const blocked = {
			getItem: (): string | null => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		};
		const first = starColourFor(blocked, 7, 1, () => 0);
		expect(starColourFor(blocked, 7, 1, () => 0.9)).toBe(first);
		expect(starColourFor(blocked, 7, 2, () => 0)).not.toBe(first);
	});

	it('has twelve colours, each defined in theme.css (ADR-51)', () => {
		const css = readFileSync(new URL('../../src/lib/theme.css', import.meta.url), 'utf8');
		expect(STAR_COLOURS).toHaveLength(12);
		for (const c of STAR_COLOURS) expect(css).toMatch(new RegExp(`--${c}: #[0-9a-f]{6};`));
	});

	it('puts the everyday colour first (ADR-61)', () => {
		expect(starLabel('plum')).toBe('Purple Plum');
		expect(starLabel('berry')).toBe('Purple Berry');
		expect(starLabel('rose')).toBe('Pink Rose');
		expect(starLabel('aqua')).toBe('Blue Aqua');
		expect(starLabel('tomato')).toBe('Red Tomato');
		expect(starLabel('periwinkle')).toBe('Purple Periwinkle');
	});
});
