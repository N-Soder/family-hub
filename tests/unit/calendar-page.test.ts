import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { seededDb, perth } from '../helpers';
import { dayOverride, dayType, member, occurrence, routineTemplate } from '../../src/lib/server/db/schema';
import type { DB } from '../../src/lib/server/db';
import { syncCalendarDays } from '../../src/lib/server/domain/calendar-days';
import { calendarQuery, dayTypeCodes, monthPage, searchPage, searchQuery, weekLabel, weekPage, SEARCH_PAST } from '../../src/lib/server/domain/calendar-page';

// The Calendar tab (ADR-45). Seed: Ari, with Sunday-to-Saturday day types
// Home, Daycare, Swimming, Daycare, Home, Daycare, Home.
const TZ = 'Australia/Perth';
const NOW = perth('2026-12-03', '12:00'); // Thursday

function feedDir(events: string[]) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-calpage-'));
	fs.writeFileSync(path.join(dir, 'feeds.json'), JSON.stringify({ feeds: [{ id: 'fam', name: 'Family', url: 'https://x.invalid/a.ics', enabled: true }] }));
	const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN', ...events, 'END:VCALENDAR'].join('\r\n');
	fs.writeFileSync(path.join(dir, 'feed_fam.ics'), body);
	return dir;
}
const ev = (uid: string, lines: string[], title: string) => ['BEGIN:VEVENT', `UID:${uid}`, 'DTSTAMP:20250101T000000Z', ...lines, `SUMMARY:${title}`, 'END:VEVENT'].join('\r\n');
const timed = (uid: string, day: string, from: string, to: string, title: string, extra: string[] = []) =>
	ev(uid, [`DTSTART;TZID=${TZ}:${day}T${from}00`, `DTEND;TZID=${TZ}:${day}T${to}00`, ...extra], title);
const allDay = (uid: string, first: string, after: string, title: string) => ev(uid, [`DTSTART;VALUE=DATE:${first}`, `DTEND;VALUE=DATE:${after}`], title);

const dir = feedDir([
	timed('dentist-old', '20251202', '1030', '1100', 'Dentist (Ari)', ['LOCATION:Smile Clinic\\, Perth']),
	timed('dentist-june', '20260609', '1400', '1430', 'Dentist (Nora)'),
	timed('dentist-next', '20261214', '0915', '1000', 'Dentist (Ari)'),
	allDay('gran', '20261204', '20261207', 'Grandma staying'),
	allDay('home-fri', '20261204', '20261205', 'Ari: Home'),
	timed('swim', '20261203', '1530', '1600', 'Swimming'),
	timed('done', '20261203', '0900', '0930', 'Plumber'),
	allDay('far', '20270302', '20270303', 'Ari: Home'),
	timed('weekly', '20260105', '1700', '1800', 'Football', ['RRULE:FREQ=WEEKLY'])
]);

let db: DB;
let ari: number;
const typeId = (name: string) => db.select().from(dayType).where(eq(dayType.name, name)).get()!.id;
beforeEach(async () => {
	db = await seededDb();
	ari = db.select().from(member).where(eq(member.kind, 'child')).get()!.id;
});

const where = (days: ReturnType<typeof weekPage>['days'], date: string) => days.find((d) => d.date === date)!.cover.map((c) => c.dayType);
const titles = (days: ReturnType<typeof weekPage>['days'], date: string) => days.find((d) => d.date === date)!.events.map((e) => e.title);

describe('calendar week', () => {
	it('runs Monday to Sunday around today; finished events are marked', () => {
		const w = weekPage(db, { dir, tz: TZ, now: NOW });
		expect(w.days.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
		expect(w).toMatchObject({ label: '30 Nov – 6 Dec', current: true, selected: '2026-12-03', prev: '2026-11-23', next: '2026-12-07' });
		expect(w.days[3].events.map((e) => [e.time, e.title, e.past])).toEqual([
			['9:00 am', 'Plumber', true],
			['3:30 pm', 'Swimming', false]
		]);
	});

	it('a multi-day event shows on every day it covers', () => {
		const w = weekPage(db, { dir, tz: TZ, now: NOW });
		for (const d of ['2026-12-04', '2026-12-05', '2026-12-06']) expect(titles(w.days, d)).toContain('Grandma staying');
		expect(titles(w.days, '2026-12-03')).not.toContain('Grandma staying');
	});

	it('goes back years, and stepping back onto this week selects today', () => {
		const old = weekPage(db, { dir, tz: TZ, now: NOW, date: '2025-12-02' });
		expect(old.label).toBe('1 – 7 Dec 2025');
		expect(titles(old.days, '2025-12-02')).toEqual(['Dentist (Ari)']);
		expect(old.current).toBe(false);
		expect(weekPage(db, { dir, tz: TZ, now: NOW, date: '2026-12-08' }).prev).toBe('2026-12-03');
	});

	it('coverage ahead: adult pick, then calendar (past the 14 synced days too), then the weekly pattern', () => {
		const w = weekPage(db, { dir, tz: TZ, now: NOW });
		expect(where(w.days, '2026-12-05')).toEqual(['Home']); // pattern, Saturday
		expect(where(w.days, '2026-12-04')).toEqual(['Home']); // "Ari: Home" over Friday's Daycare
		expect(titles(w.days, '2026-12-04')).toEqual(['Grandma staying']); // the coverage line says it
		expect(where(w.days, '2026-12-03')).toEqual(['Swimming']); // a timed "Swimming" event
		expect(titles(w.days, '2026-12-03')).toContain('Swimming'); // keeps its time in the list
		const march = weekPage(db, { dir, tz: TZ, now: NOW, date: '2027-03-02' });
		expect(where(march.days, '2027-03-02')).toEqual(['Home']); // Tuesday is Swimming by pattern

		db.insert(dayOverride).values({ memberId: ari, localDate: '2026-12-04', dayTypeId: typeId('Daycare'), source: 'admin' }).run();
		const picked = weekPage(db, { dir, tz: TZ, now: NOW });
		expect(where(picked.days, '2026-12-04')).toEqual(['Daycare']);
		expect(titles(picked.days, '2026-12-04')).toContain('Ari: Home'); // disagrees, so it stays visible
	});

	it('past days show only what is on record, never the weekly pattern', () => {
		const template = db.select().from(routineTemplate).where(eq(routineTemplate.memberId, ari)).get()!;
		db.insert(occurrence).values({ templateId: template.id, localDate: '2026-12-01', dayTypeId: typeId('Home'), generatedAt: NOW.toISOString() }).run();
		const w = weekPage(db, { dir, tz: TZ, now: NOW });
		expect(where(w.days, '2026-11-30')).toEqual([]);
		expect(where(w.days, '2026-12-01')).toEqual(['Home']);
	});

	it('uses the weekly pattern before a generated fallback today and keeps saved calendar days on partial reads', () => {
		const template = db.select().from(routineTemplate).where(eq(routineTemplate.memberId, ari)).get()!;
		db.insert(occurrence).values({ templateId: template.id, localDate: '2026-12-03', dayTypeId: typeId('Swimming'), generatedAt: NOW.toISOString() }).run();
		expect(where(weekPage(db, { tz: TZ, now: NOW }).days, '2026-12-03')).toEqual(['Home']);

		const partial = feedDir([allDay('home', '20261203', '20261204', 'Ari: Home')]);
		fs.writeFileSync(path.join(partial, 'feeds.json'), JSON.stringify({ feeds: [
			{ id: 'fam', name: 'Family' }, { id: 'missing', name: 'Ari' }
		] }));
		db.insert(dayOverride).values({ memberId: ari, localDate: '2026-12-03', dayTypeId: typeId('Daycare'), source: 'calendar' }).run();
		const w = weekPage(db, { dir: partial, tz: TZ, now: NOW });
		expect(w.error).toContain('Ari');
		expect(where(w.days, '2026-12-03')).toEqual(['Daycare']);
		expect(titles(w.days, '2026-12-03')).toEqual(['Ari: Home']);
		expect(syncCalendarDays(db, partial, TZ, '2026-12-03').changed).toEqual([]);
	});

	it('includes floating dates at both ends of a week across household time zones', () => {
		const edge = feedDir([
			allDay('first', '20261130', '20261201', 'First day'),
			ev('last-repeat', ['DTSTART;VALUE=DATE:20261129', 'RRULE:FREQ=WEEKLY'], 'Last day')
		]);
		for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
			const w = weekPage(db, { dir: edge, tz, now: NOW, date: '2026-12-03' });
			expect(titles(w.days, '2026-11-30')).toEqual(['First day']);
			expect(titles(w.days, '2026-12-06')).toEqual(['Last day']);
		}
	});

	it('without a calendar the week still shows who is where from today', () => {
		const w = weekPage(db, { tz: TZ, now: NOW });
		expect(w.connected).toBe(false);
		expect(where(w.days, '2026-12-05')).toEqual(['Home']);
		expect(w.days.every((d) => d.events.length === 0)).toBe(true);
	});
});

describe('calendar month', () => {
	it('is whole weeks around the month, with the chosen day in full', () => {
		const m = monthPage(db, { dir, tz: TZ, now: NOW, date: '2026-12-14' });
		expect(m.label).toBe('December 2026');
		expect([m.cells[0].date, m.cells.at(-1)!.date, m.cells.length]).toEqual(['2026-11-30', '2027-01-03', 35]);
		expect(m.cells.filter((c) => c.inMonth)).toHaveLength(31);
		expect(m.day.events.map((e) => e.title)).toEqual(['Dentist (Ari)', 'Football']);
		expect(m).toMatchObject({ prev: '2026-11-01', next: '2027-01-01', current: true, kids: [{ id: ari, name: 'Ari' }] });
		expect(m.codes.map((c) => c.code).sort()).toEqual(['D', 'H', 'S']);
		expect(monthPage(db, { dir, tz: TZ, now: NOW, date: '2027-01-09' }).prev).toBe('2026-12-03');
	});

	it('day type codes grow until they tell the names apart', () => {
		expect(dayTypeCodes(['Home', 'Daycare', 'Swimming', 'school', 'Holiday'])).toEqual(['Hom', 'D', 'Sw', 'Sc', 'Hol']);
		expect(new Set(dayTypeCodes(['Home', 'Homework', 'Home office', 'HO2'])).size).toBe(4);
	});
});

describe('calendar search', () => {
	it('coming up soonest first, then the past newest first by year', () => {
		const s = searchPage(db, { dir, tz: TZ, now: NOW, q: 'dentist' });
		expect(s.upcoming.map((h) => [h.date, h.label])).toEqual([['2026-12-14', 'Mon 14 Dec']]);
		expect(s.past.map((g) => [g.heading, g.hits.map((h) => h.date)])).toEqual([
			['Earlier in 2026', ['2026-06-09']],
			['2025', ['2025-12-02']]
		]);
	});

	it('every word must match the title, place or calendar; ranges are labelled', () => {
		expect(searchPage(db, { dir, tz: TZ, now: NOW, q: 'perth dentist' }).past.flatMap((g) => g.hits).map((h) => h.date)).toEqual(['2025-12-02']);
		expect(searchPage(db, { dir, tz: TZ, now: NOW, q: 'GRANDMA' }).upcoming[0].label).toBe('4 Dec – 6 Dec');
		expect(searchPage(db, { dir, tz: TZ, now: NOW, q: 'zzz' })).toMatchObject({ upcoming: [], past: [] });
	});

	it('long repeats are capped, with the rest counted', () => {
		const s = searchPage(db, { dir, tz: TZ, now: NOW, q: 'football' });
		expect(s.upcoming).toHaveLength(10);
		expect(s.upcomingMore).toBeGreaterThan(50);
		expect(s.past.flatMap((g) => g.hits)).toHaveLength(SEARCH_PAST);
		expect(s.pastMore).toBe(48 - SEARCH_PAST); // Mondays 5 Jan to 30 Nov 2026
		expect(searchPage(db, { dir, tz: TZ, now: NOW, q: 'football', pastLimit: 60 }).pastMore).toBe(0);
	});

	it('searches between the two household anniversaries, including both dates', () => {
		const edges = feedDir([
			allDay('too-old', '20161202', '20161203', 'Trip'),
			allDay('oldest', '20161203', '20161204', 'Trip'),
			allDay('latest', '20281203', '20281204', 'Trip'),
			allDay('too-new', '20281204', '20281205', 'Trip')
		]);
		const s = searchPage(db, { dir: edges, tz: TZ, now: NOW, q: 'trip' });
		expect(s.past.flatMap((group) => group.hits).map((h) => h.date)).toEqual(['2016-12-03']);
		expect(s.upcoming.map((h) => h.date)).toEqual(['2028-12-03']);
	});

	it('one letter searches nothing; no calendar says so', () => {
		expect(searchPage(db, { dir, tz: TZ, now: NOW, q: 'd' })).toMatchObject({ connected: true, upcoming: [], past: [] });
		expect(searchPage(db, { tz: TZ, now: NOW, q: 'dentist' }).connected).toBe(false);
	});
});

describe('calendar addresses', () => {
	it('odd values fall back instead of failing', () => {
		expect(calendarQuery.parse({})).toEqual({ view: 'week', date: undefined });
		expect(calendarQuery.parse({ view: 'month', date: '2026-02-28' })).toEqual({ view: 'month', date: '2026-02-28' });
		for (const date of ['2026-02-30', '2026-13-01', 'yesterday', '0001-01-01']) expect(calendarQuery.parse({ view: 'year', date })).toEqual({ view: 'week', date: undefined });
		expect(searchQuery.parse({ q: '  swim ', n: 'lots' })).toEqual({ q: 'swim', n: SEARCH_PAST });
		expect(searchQuery.parse({ q: 'x'.repeat(200) }).q).toBe('');
		expect(searchQuery.parse({ n: '1020' }).n).toBe(1000);
	});

	it('labels carry the year only when it is not this one', () => {
		expect(weekLabel('2026-12-07', '2026-12-03')).toBe('7 – 13 Dec');
		expect(weekLabel('2026-12-28', '2026-12-03')).toBe('28 Dec – 3 Jan 2027');
	});
});
