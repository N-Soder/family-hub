import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STAR_COLOURS } from '../../src/lib/star-colour';
import { personTone, TONE_COUNT, TONES, toneAt } from '../../src/lib/tones';

const css = readFileSync('src/lib/theme.css', 'utf8');
const value = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`))?.[1];
const lum = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const v = parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

describe('tones (ADR-54)', () => {
	it('keeps the original five first, in order', () => {
		expect(TONES.slice(0, 5)).toEqual(['tomato', 'teal', 'sun', 'plum', 'sky']);
		expect([0, 1, 2, 3, 4].map(toneAt)).toEqual([0, 1, 2, 3, 4]);
		expect([0, 1, 2, 3, 4].map(personTone)).toEqual([2, 1, 3, 4, 0]);
	});

	it('gives twelve different tones before wrapping', () => {
		expect(TONE_COUNT).toBe(12);
		const twelve = Array.from({ length: 12 }, (_, i) => toneAt(i));
		expect(new Set(twelve).size).toBe(12);
		expect(new Set(Array.from({ length: 12 }, (_, i) => personTone(i))).size).toBe(12);
		expect(toneAt(5)).toBe(5);
		expect(toneAt(6)).toBe(6);
		expect(toneAt(12)).toBe(0);
		expect(toneAt(13)).toBe(1);
		expect(toneAt(-1)).toBe(11);
		expect(personTone(12)).toBe(personTone(0));
	});

	it('uses the twelve star colours, with no hue-wheel neighbours side by side', () => {
		expect([...TONES].sort()).toEqual([...STAR_COLOURS].sort());
		const wheel = (c: string) => STAR_COLOURS.indexOf(c as (typeof STAR_COLOURS)[number]);
		for (let i = 0; i < TONE_COUNT; i++) {
			const gap = Math.abs(wheel(TONES[i]) - wheel(TONES[toneAt(i + 1)]));
			expect(Math.min(gap, 12 - gap), `${TONES[i]} beside ${TONES[toneAt(i + 1)]}`).toBeGreaterThan(1);
		}
	});

	it('has a .tone-N rule and readable ink for every tone', () => {
		TONES.forEach((name, i) => {
			expect(css).toContain(`.tone-${i} { --tone: var(--${name}); --tone-soft: var(--${name}-soft); --tone-ink: var(--${name}-ink); }`);
			const [soft, ink] = [value(`${name}-soft`), value(`${name}-ink`)];
			expect(value(name) && soft && ink, name).toBeTruthy();
			expect(contrast(ink!, soft!), `${name} ink on soft`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(ink!, value('bg')!), `${name} ink on the page`).toBeGreaterThanOrEqual(4.5);
		});
	});
});
