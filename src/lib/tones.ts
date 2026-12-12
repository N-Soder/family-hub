// The colour tones (`.tone-N` in theme.css, ADR-54). Lists of things (steps, lists, notes, day
// types, people) take them by position and cycle through all twelve before one repeats. The order
// keeps neighbours apart on the hue wheel; the first five are the original tones, so stored shop
// tones and the colours of the first five things are unchanged.

/** Tone index → theme colour name. */
export const TONES = ['tomato', 'teal', 'sun', 'plum', 'sky', 'tangerine', 'leaf', 'berry', 'aqua', 'rose', 'lime', 'periwinkle'] as const;
export const TONE_COUNT = TONES.length;

/** The tone for the thing at position `i` (any integer). */
export function toneAt(i: number): number {
	return ((i % TONE_COUNT) + TONE_COUNT) % TONE_COUNT;
}

/** People (children, members) start on marigold, then teal, plum, sky, tomato, then the rest. */
const PEOPLE = [2, 1, 3, 4, 0, 6, 7, 8, 9, 10, 11, 5];

/** The tone for the person at position `i`. */
export function personTone(i: number): number {
	return PEOPLE[toneAt(i)];
}
