// The "All done!" star's colour on the kid view. One routine on one day (an occurrence) keeps its
// colour however often it is undone and finished again; a new one avoids the colours of that
// child's last few finished routines. Remembered per tablet.

/** Theme colour names (theme.css), in hue order. Twelve picked by the owner (ADR-51); the closest
    pairs (tangerine/tomato, aqua/sky, periwinkle/plum) still read apart as a full-screen flood. */
export const STAR_COLOURS = ['tomato', 'tangerine', 'sun', 'lime', 'leaf', 'teal', 'aqua', 'sky', 'periwinkle', 'plum', 'berry', 'rose'] as const;
export type StarColour = (typeof STAR_COLOURS)[number];

/** The everyday colour each one belongs to, shown after its name ("Aqua blue", ADR-55). */
export const STAR_FAMILY: Record<StarColour, string> = {
	tomato: 'red',
	tangerine: 'orange',
	sun: 'yellow',
	lime: 'green',
	leaf: 'green',
	teal: 'green',
	aqua: 'blue',
	sky: 'blue',
	periwinkle: 'purple',
	plum: 'purple',
	berry: 'pink',
	rose: 'pink'
};

/** What the kid view shows for a star: "Aqua blue". */
export const starLabel = (c: StarColour) => `${c[0].toUpperCase()}${c.slice(1)} ${STAR_FAMILY[c]}`;

/** A new star differs from this many before it. */
export const NO_REPEAT = 3;
/** Finished routines remembered per child: a few days' worth. */
const KEEP = 20;

type Entry = { id: number; colour: StarColour };
const key = (kidId: number) => `fh-star-${kidId}`;

const isEntry = (v: unknown): v is Entry => {
	const e = v as Partial<Entry> | null;
	return typeof e?.id === 'number' && STAR_COLOURS.includes(e.colour as StarColour);
};

/** With storage blocked, the colours still hold until the page reloads. */
const memory = new Map<number, Entry[]>();

function read(store: Pick<Storage, 'getItem'>, kidId: number): Entry[] {
	try {
		const v: unknown = JSON.parse(store.getItem(key(kidId)) ?? 'null');
		if (Array.isArray(v)) return v.filter(isEntry);
	} catch {
		/* blocked or unreadable: use what this page remembers */
	}
	return memory.get(kidId) ?? [];
}

/** The colour for this child's routine today: the one it already has, else a new pick. */
export function starColourFor(store: Pick<Storage, 'getItem' | 'setItem'>, kidId: number, occurrenceId: number, random = Math.random): StarColour {
	const entries = read(store, kidId);
	const known = entries.find((e) => e.id === occurrenceId);
	if (known) return known.colour;
	const recent = entries.slice(-NO_REPEAT).map((e) => e.colour);
	const free = STAR_COLOURS.filter((c) => !recent.includes(c));
	const colour = free[Math.floor(random() * free.length)];
	const next = [...entries, { id: occurrenceId, colour }].slice(-KEEP);
	memory.set(kidId, next);
	try {
		store.setItem(key(kidId), JSON.stringify(next));
	} catch {
		/* not remembered past this page */
	}
	return colour;
}
