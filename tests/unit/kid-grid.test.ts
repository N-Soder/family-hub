import { describe, expect, it } from 'vitest';
import { kidColumns } from '../../src/lib/kid-grid';

describe('kidColumns (ADR-57)', () => {
	it('lays six cards 2×3 on an upright iPad and 3×2 on its side', () => {
		expect(kidColumns(6, 794, 940, 230, 20)).toBe(2);
		expect(kidColumns(6, 1154, 590, 230, 20)).toBe(3);
	});

	it('uses one column on a phone', () => {
		expect(kidColumns(6, 362, 600, 230, 20)).toBe(1);
	});

	it('never makes a card narrower than the minimum', () => {
		expect(kidColumns(12, 1154, 300, 230, 20)).toBe(4);
	});

	it('copes with one card and with no size yet', () => {
		expect(kidColumns(1, 1000, 800, 230, 20)).toBe(1);
		expect(kidColumns(6, 0, 0, 230, 20)).toBe(1);
	});

	it('puts four cards 2×2 on a landscape screen rather than one long row', () => {
		expect(kidColumns(4, 1154, 590, 230, 20)).toBe(2);
	});

	it('keeps 3 columns when the space is short, as in iPad Safari with its toolbars', () => {
		expect(kidColumns(5, 1040, 470, 230, 20)).toBe(3);
		expect(kidColumns(6, 1040, 470, 230, 20)).toBe(3);
		expect(kidColumns(6, 1040, 300, 230, 20)).toBe(3);
	});
});
