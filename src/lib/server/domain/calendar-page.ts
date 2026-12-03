import { and, eq, gte, lte } from 'drizzle-orm';
import { z } from 'zod';
import type { DB } from '../db';
import { dayOverride, dayType, member, occurrence, routineTemplate, weeklyPattern } from '../db/schema';
import { calendarInstances, type Instance } from './calendar';
import { calendarDays, matchDayTypeEvent } from './calendar-days';
import { addDays, localParts, weekdayOf, DEFAULT_TZ } from './time';

// The Planner's Calendar tab (ADR-45): a week, a month and a search over the feeds Tesserae
// downloads (ADR-19). Read only. Each day carries "coverage": every child's day type.

export const SEARCH_YEARS_BACK = 10;
export const SEARCH_YEARS_AHEAD = 2;
export const SEARCH_MIN = 2;
export const SEARCH_UPCOMING = 10;
export const SEARCH_PAST = 30;
export const SEARCH_PAST_MAX = 1000;

const isoDate = z
	.string()
	.regex(/^[1-9]\d{3}-\d{2}-\d{2}$/)
	.refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s);

/** `?view=month&date=2026-12-14`; anything odd falls back to this week. */
export const calendarQuery = z.object({
	view: z.enum(['week', 'month']).catch('week'),
	date: isoDate.optional().catch(undefined)
});
/** `?q=dentist&n=60` (`n` = how many past results to show). */
export const searchQuery = z.object({
	q: z.string().trim().max(100).catch(''),
	n: z.coerce.number().int().min(SEARCH_PAST).catch(SEARCH_PAST).transform((n) => Math.min(n, SEARCH_PAST_MAX))
});

export type Who = { name: string; icon: string; tone: number };
export type PageEvent = { key: string; title: string; time: string | null; location: string | null; who: Who | null; past: boolean };
/** One child's day type on one date. `code` is the month grid's short form ("D", "Sw"). */
export type Cover = { memberId: number; name: string; dayType: string; code: string; tone: number };
export type PageDay = { date: string; weekday: string; day: number; label: string; today: boolean; past: boolean; cover: Cover[]; events: PageEvent[] };

type Base = { connected: boolean; error: string | null; label: string; prev: string; next: string; current: boolean; selected: string };
export type WeekPage = Base & { days: PageDay[] };
export type MonthPage = Base & {
	cells: Array<PageDay & { inMonth: boolean }>;
	day: PageDay;
	kids: Array<{ id: number; name: string }>;
	codes: Array<{ code: string; name: string; tone: number }>;
};

export type Hit = { key: string; date: string; label: string; title: string; time: string | null; location: string | null; who: Who | null };
export type SearchPage = {
	connected: boolean;
	error: string | null;
	q: string;
	upcoming: Hit[];
	upcomingMore: number;
	past: Array<{ heading: string; hits: Hit[] }>;
	pastMore: number;
};

type Opts = { dir?: string; tz?: string; now?: Date };

const fmt = (date: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-AU', { ...o, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const clock = (tz: string) => {
	const f = new Intl.DateTimeFormat('en-AU', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
	return (d: Date) => f.format(d).replace(/\s/g, ' ');
};

export const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));
const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
function addMonths(date: string, n: number): string {
	const d = new Date(`${monthStart(date)}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() + n);
	return d.toISOString().slice(0, 10);
}

/** The shortest distinct prefix, with a numbered suffix when three letters are shared. */
export function dayTypeCodes(names: string[]): string[] {
	const prefixes = names.map((name) => Array.from(name.trim().toLowerCase()));
	const used = new Set<string>();
	return prefixes.map((letters, i) => {
		const prefix = (length: number) => letters.slice(0, length).join('');
		const length = [1, 2].find((n) => !prefixes.some((other, j) => j !== i && other.slice(0, n).join('') === prefix(n))) ?? 3;
		const base = prefix(length);
		let code = base.charAt(0).toUpperCase() + base.slice(1);
		for (let n = 2; used.has(code); n++) code = `${base.slice(0, 2).toUpperCase()}${n}`;
		used.add(code);
		return code;
	});
}

function people(db: DB) {
	const all = db.select().from(member).orderBy(member.sort, member.id).all();
	const byFeed = new Map<string, Who>(all.map((m, i) => [m.name.toLowerCase(), { name: m.name, icon: m.icon, tone: i % 5 }]));
	return { all, kids: all.filter((m) => m.active && m.kind === 'child'), who: (feed: string) => byFeed.get(feed.toLowerCase()) ?? null };
}

function types(db: DB) {
	const rows = db.select().from(dayType).orderBy(dayType.sort, dayType.id).all();
	const codes = dayTypeCodes(rows.map((t) => t.name));
	// Tones by position, as on Schedule.
	return { rows, byId: new Map(rows.map((t, i) => [t.id, { name: t.name, code: codes[i], tone: (i + 1) % 5 }])) };
}

const onDay = (date: string, i: Instance) => (i.allDay ? i.startDate <= date && date <= i.endDate : i.startDate === date);
const order = (a: Instance, b: Instance) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime();
const keyOf = (i: Instance) => `${i.title.toLowerCase()}|${i.allDay ? i.startDate : i.start.toISOString()}`;
/** The same event in two calendars counts once, as on the wall. */
function unique(list: Instance[]): Instance[] {
	const seen = new Set<string>();
	return list.filter((i) => !seen.has(keyOf(i)) && Boolean(seen.add(keyOf(i))));
}

/**
 * Every date in `from`..`to` with its events and each child's day type.
 *
 * Coverage: from today on, an adult's pick, then the calendar, then the weekly pattern (as
 * `resolveDayType`, but the calendar is read directly so it reaches past the 14 synced days).
 * Past days show only what is on record (the generated routine, a stored pick or a calendar
 * entry): the weekly pattern may have changed since.
 */
function daysIn(db: DB, opts: Opts, from: string, to: string): { connected: boolean; error: string | null; days: PageDay[]; kids: MonthPage['kids'] } {
	const tz = opts.tz ?? DEFAULT_TZ;
	const now = opts.now ?? new Date();
	const today = localParts(now, tz).date;
	const cal = calendarInstances(opts.dir, tz, from, to);
	const { all, kids, who } = people(db);
	const dt = types(db);
	const fromCalendar = new Map(calendarDays(cal.list, from, to, all, dt.rows).map((d) => [`${d.memberId}|${d.date}`, d.dayTypeId]));
	const overrides = new Map(
		db
			.select()
			.from(dayOverride)
			.where(and(gte(dayOverride.localDate, from), lte(dayOverride.localDate, to)))
			.all()
			.map((o) => [`${o.memberId}|${o.localDate}`, o])
	);
	const generated = new Map<string, number>();
	for (const g of db
		.select({ memberId: routineTemplate.memberId, date: occurrence.localDate, dayTypeId: occurrence.dayTypeId })
		.from(occurrence)
		.innerJoin(routineTemplate, eq(routineTemplate.id, occurrence.templateId))
		.where(and(gte(occurrence.localDate, from), lte(occurrence.localDate, to)))
		.orderBy(occurrence.generatedAt, occurrence.id)
		.all())
		if (g.dayTypeId !== null) generated.set(`${g.memberId}|${g.date}`, g.dayTypeId);
	const pattern = new Map(db.select().from(weeklyPattern).all().map((p) => [`${p.memberId}|${p.weekday}`, p.dayTypeId]));

	const dayTypeOf = (memberId: number, date: string): number | undefined => {
		const k = `${memberId}|${date}`;
		const stored = overrides.get(k);
		if (date < today) return generated.get(k) ?? stored?.dayTypeId ?? fromCalendar.get(k);
		if (stored?.source === 'admin') return stored.dayTypeId;
		// A feed that failed to load keeps the last synced calendar day.
		const synced = cal.error || !cal.connected ? stored?.dayTypeId : undefined;
		return synced ?? fromCalendar.get(k) ?? pattern.get(`${memberId}|${weekdayOf(date)}`) ?? (date === today ? generated.get(k) : undefined);
	};

	const time = clock(tz);
	const days: PageDay[] = [];
	for (let date = from; date <= to; date = addDays(date, 1)) {
		const cover = kids.flatMap<Cover>((k) => {
			const id = dayTypeOf(k.id, date);
			const t = id === undefined ? undefined : dt.byId.get(id);
			return t ? [{ memberId: k.id, name: k.name, dayType: t.name, code: t.code, tone: t.tone }] : [];
		});
		// An all-day "Ari: Daycare" is already the coverage line; anything the line does not say stays.
		const said = (i: Instance) => {
			if (!i.allDay) return false;
			const m = matchDayTypeEvent(i.title, i.feed, kids, dt.rows);
			if (!m) return false;
			const targets = m.memberId === null ? kids.map((k) => k.id) : [m.memberId];
			return targets.length > 0 && targets.every((id) => dayTypeOf(id, date) === m.dayTypeId);
		};
		const events = unique(cal.list.filter((i) => onDay(date, i) && !said(i)).sort(order)).map<PageEvent>((i) => ({
			key: keyOf(i),
			title: i.title,
			time: i.allDay ? null : time(i.start),
			location: i.location,
			who: who(i.feed),
			past: date === today && !i.allDay && (i.end ?? i.start).getTime() <= now.getTime()
		}));
		days.push({
			date,
			weekday: fmt(date, { weekday: 'short' }),
			day: Number(date.slice(8)),
			label: fmt(date, { weekday: 'long', day: 'numeric', month: 'long' }),
			today: date === today,
			past: date < today,
			cover,
			events
		});
	}
	return { connected: cal.connected, error: cal.error, days, kids: kids.map(({ id, name }) => ({ id, name })) };
}

/** "7 – 13 Dec", "30 Nov – 6 Dec", with the year when it is not this one. */
export function weekLabel(monday: string, today: string): string {
	const sunday = addDays(monday, 6);
	const end = fmt(sunday, { day: 'numeric', month: 'short' });
	const start = monday.slice(0, 7) === sunday.slice(0, 7) ? String(Number(monday.slice(8))) : fmt(monday, { day: 'numeric', month: 'short' });
	const year = sunday.slice(0, 4) === today.slice(0, 4) ? '' : ` ${sunday.slice(0, 4)}`;
	return `${start} – ${end}${year}`;
}

/** The Monday-to-Sunday week holding `date` (default: today). */
export function weekPage(db: DB, opts: Opts & { date?: string } = {}): WeekPage {
	const today = localParts(opts.now ?? new Date(), opts.tz ?? DEFAULT_TZ).date;
	const selected = opts.date ?? today;
	const monday = mondayOf(selected);
	const thisMonday = mondayOf(today);
	const got = daysIn(db, opts, monday, addDays(monday, 6));
	// Stepping back onto this week selects today again.
	const step = (n: number) => (addDays(monday, n) === thisMonday ? today : addDays(monday, n));
	return {
		connected: got.connected,
		error: got.error,
		label: weekLabel(monday, today),
		prev: step(-7),
		next: step(7),
		current: monday === thisMonday,
		selected,
		days: got.days
	};
}

/** The month holding `date` as whole Monday-first weeks, plus the chosen day in full. */
export function monthPage(db: DB, opts: Opts & { date?: string } = {}): MonthPage {
	const today = localParts(opts.now ?? new Date(), opts.tz ?? DEFAULT_TZ).date;
	const selected = opts.date ?? today;
	const first = monthStart(selected);
	const last = addDays(addMonths(first, 1), -1);
	const got = daysIn(db, opts, mondayOf(first), addDays(mondayOf(last), 6));
	const step = (n: number) => (addMonths(first, n) === monthStart(today) ? today : addMonths(first, n));
	const used = new Map(got.days.flatMap((d) => d.cover).map((c) => [c.code, { code: c.code, name: c.dayType, tone: c.tone }]));
	return {
		connected: got.connected,
		error: got.error,
		label: fmt(first, { month: 'long', year: 'numeric' }),
		prev: step(-1),
		next: step(1),
		current: first === monthStart(today),
		selected,
		cells: got.days.map((d) => ({ ...d, inMonth: d.date.slice(0, 7) === first.slice(0, 7) })),
		day: got.days.find((d) => d.date === selected)!,
		kids: got.kids,
		codes: [...used.values()]
	};
}

/**
 * Events whose title, place or calendar name holds every word of `q`: coming up soonest first,
 * then the past newest first, by year.
 */
export function searchPage(db: DB, opts: Opts & { q: string; pastLimit?: number }): SearchPage {
	const tz = opts.tz ?? DEFAULT_TZ;
	const now = opts.now ?? new Date();
	const today = localParts(now, tz).date;
	const q = opts.q.trim();
	const words = q.toLowerCase().split(/\s+/).filter(Boolean);
	const none = { q, upcoming: [], upcomingMore: 0, past: [], pastMore: 0 };
	const year = Number(today.slice(0, 4));
	const anniversary = (offset: number) => {
		const month = Number(today.slice(5, 7));
		const lastDay = new Date(Date.UTC(year + offset, month, 0)).getUTCDate();
		const day = Math.min(Number(today.slice(8)), lastDay);
		return `${year + offset}-${today.slice(5, 7)}-${String(day).padStart(2, '0')}`;
	};
	const searching = q.length >= SEARCH_MIN;
	const cal = calendarInstances(
		opts.dir,
		tz,
		searching ? anniversary(-SEARCH_YEARS_BACK) : today,
		searching ? anniversary(SEARCH_YEARS_AHEAD) : today
	);
	if (!cal.connected || !searching) return { connected: cal.connected, error: cal.error, ...none };

	const found = unique(
		cal.list.filter((i) => {
			const text = `${i.title} ${i.fullLocation ?? i.location ?? ''} ${i.feed}`.toLowerCase();
			return words.every((w) => text.includes(w));
		})
	);
	const over = (i: Instance) => (i.allDay ? i.endDate < today : (i.end ?? i.start).getTime() <= now.getTime());
	const ahead = found.filter((i) => !over(i)).sort((a, b) => a.startDate.localeCompare(b.startDate) || order(a, b));
	const behind = found.filter(over).sort((a, b) => b.startDate.localeCompare(a.startDate) || b.start.getTime() - a.start.getTime());

	const { who } = people(db);
	const time = clock(tz);
	const short = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
	const hit = (i: Instance): Hit => ({
		key: keyOf(i),
		date: i.startDate,
		label: i.endDate > i.startDate ? `${fmt(i.startDate, { day: 'numeric', month: 'short' })} – ${fmt(i.endDate, { day: 'numeric', month: 'short' })}` : short(i.startDate),
		title: i.title,
		time: i.allDay ? null : time(i.start),
		location: i.location,
		who: who(i.feed)
	});
	const limit = opts.pastLimit ?? SEARCH_PAST;
	const past: SearchPage['past'] = [];
	for (const i of behind.slice(0, limit)) {
		const y = i.startDate.slice(0, 4);
		const heading = y === today.slice(0, 4) ? `Earlier in ${y}` : y;
		if (past.at(-1)?.heading !== heading) past.push({ heading, hits: [] });
		past.at(-1)!.hits.push(hit(i));
	}
	return {
		connected: true,
		error: cal.error,
		q,
		upcoming: ahead.slice(0, SEARCH_UPCOMING).map(hit),
		upcomingMore: Math.max(0, ahead.length - SEARCH_UPCOMING),
		past,
		pastMore: Math.max(0, behind.length - limit)
	};
}
