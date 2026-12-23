import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { perth, seededDb } from '../helpers';
import { occurrence } from '../../src/lib/server/db/schema';
import { setRainbow, setChristmas, todayBoard } from '../../src/lib/server/planner';
import { parseForm, rainbowForm } from '../../src/lib/server/forms';

// ADR-52: a grown-up turns on a rainbow "All done!" star for one of today's routines.
const MON_7AM = perth('2026-10-26', '07:00');

describe('rainbow star', () => {
	it('is off by default and turns on and off for one routine today', async () => {
		const db = await seededDb();
		const routines = todayBoard(db, MON_7AM).find((b) => b.member.kind === 'child')!.routines;
		expect(routines.every((r) => r.occurrence.rainbow === false)).toBe(true);
		const [first, second] = routines;
		expect(setRainbow(db, first.occurrence.id, true, MON_7AM)).toBe(true);
		const rainbow = (id: number) => db.select().from(occurrence).where(eq(occurrence.id, id)).get()!.rainbow;
		expect(rainbow(first.occurrence.id)).toBe(true);
		expect(rainbow(second.occurrence.id)).toBe(false);
		expect(setRainbow(db, first.occurrence.id, false, MON_7AM)).toBe(true);
		expect(rainbow(first.occurrence.id)).toBe(false);
	});

	it('switches between Christmas and rainbow for today, independently per routine', async () => {
		const db = await seededDb();
		const [first, second] = todayBoard(db, MON_7AM).find((b) => b.member.kind === 'child')!.routines;
		const state = (id: number) => db.select().from(occurrence).where(eq(occurrence.id, id)).get()!;
		expect(state(first.occurrence.id).christmas).toBe(false);
		expect(setRainbow(db, first.occurrence.id, true, MON_7AM)).toBe(true);
		expect(setChristmas(db, first.occurrence.id, true, MON_7AM)).toBe(true);
		expect(state(first.occurrence.id)).toMatchObject({ christmas: true, rainbow: false });
		expect(state(second.occurrence.id).christmas).toBe(false);
		expect(setRainbow(db, first.occurrence.id, true, MON_7AM)).toBe(true);
		expect(state(first.occurrence.id)).toMatchObject({ christmas: false, rainbow: true });
		expect(setChristmas(db, first.occurrence.id, true, perth('2026-10-27', '07:00'))).toBe(false);
		expect(setChristmas(db, 99999, true, MON_7AM)).toBe(false);
		expect(setChristmas(db, first.occurrence.id, true, MON_7AM)).toBe(true);
		expect(setChristmas(db, first.occurrence.id, false, MON_7AM)).toBe(true);
		expect(state(first.occurrence.id)).toMatchObject({ christmas: false, rainbow: false });
	});

	it("refuses a routine that is not today's", async () => {
		const db = await seededDb();
		const occ = todayBoard(db, MON_7AM).find((b) => b.member.kind === 'child')!.routines[0].occurrence;
		const nextDay = perth('2026-10-27', '07:00');
		expect(setRainbow(db, occ.id, true, nextDay)).toBe(false);
		expect(setRainbow(db, 99999, true, MON_7AM)).toBe(false);
	});

	it('takes a routine id and on/off from the form', () => {
		const f = (o: Record<string, string>) => {
			const fd = new FormData();
			for (const [k, v] of Object.entries(o)) fd.set(k, v);
			return parseForm(rainbowForm, fd);
		};
		expect(f({ occurrenceId: '7', on: '1' })).toMatchObject({ success: true, data: { occurrenceId: 7, on: true } });
		expect(f({ occurrenceId: '7', on: 'yes' }).success).toBe(false);
	});
});
