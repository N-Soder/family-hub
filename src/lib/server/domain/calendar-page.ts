import { z } from 'zod';
import type { DB } from '../db';
import { plannedMeals, type Meal } from './recipes';
import { member } from '../db/schema';
import { calendarInstances, type Instance } from './calendar';
import { addDays, localParts, weekdayOf, DEFAULT_TZ } from './time';
import { toneAt } from '../../tones';

// The Planner's Calendar tab (ADR-45): a week, a month and a search over the feeds Tesserae
// downloads (ADR-19). External feeds are read only. Local meals join the week and month (ADR-60).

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
	date: isoDate.optional().catch(undefined),
	/** `step=1`: the date only says which week to show (the ‹ › arrows), so no day is chosen. */
	step: z.literal('1').optional().catch(undefined)
});
/** `?q=dentist&n=60` (`n` = how many past results to show). */
export const searchQuery = z.object({
	q: z.string().trim().max(100).catch(''),
	n: z.coerce.number().int().min(SEARCH_PAST).catch(SEARCH_PAST).transform((n) => Math.min(n, SEARCH_PAST_MAX))
});

export type Who = { name: string; icon: string; tone: number };
export type PageEvent = { key: string; title: string; time: string | null; location: string | null; who: Who | null; past: boolean };
export type PageDay = { date: string; weekday: string; day: number; label: string; today: boolean; past: boolean; events: PageEvent[]; meals: Meal[] };

type Base = { connected: boolean; error: string | null; label: string; prev: string; next: string; current: boolean; selected: string };
export type WeekPage = Base & { days: PageDay[] };
export type MonthPage = Base & {
	cells: Array<PageDay & { inMonth: boolean }>;
	day: PageDay;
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

/** Events from a calendar named after a member carry that member's glyph. */
function whoIs(db: DB): (feed: string) => Who | null {
	const all = db.select().from(member).orderBy(member.sort, member.id).all();
	const byFeed = new Map<string, Who>(all.map((m, i) => [m.name.toLowerCase(), { name: m.name, icon: m.icon, tone: toneAt(i) }]));
	return (feed) => byFeed.get(feed.toLowerCase()) ?? null;
}

const onDay = (date: string, i: Instance) => (i.allDay ? i.startDate <= date && date <= i.endDate : i.startDate === date);
const order = (a: Instance, b: Instance) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime();
const keyOf = (i: Instance) => `${i.title.toLowerCase()}|${i.allDay ? i.startDate : i.start.toISOString()}`;
/** The same event in two calendars counts once, as on the wall. */
function unique(list: Instance[]): Instance[] {
	const seen = new Set<string>();
	return list.filter((i) => !seen.has(keyOf(i)) && Boolean(seen.add(keyOf(i))));
}

/** Every date in `from`..`to` with its events. */
function daysIn(db: DB, opts: Opts, from: string, to: string): { connected: boolean; error: string | null; days: PageDay[] } {
	const tz = opts.tz ?? DEFAULT_TZ;
	const now = opts.now ?? new Date();
	const today = localParts(now, tz).date;
	const cal = calendarInstances(opts.dir, tz, from, to);
	const who = whoIs(db);
	const time = clock(tz);
	const meals = plannedMeals(db, from, to);
	const days: PageDay[] = [];
	for (let date = from; date <= to; date = addDays(date, 1)) {
		const events = unique(cal.list.filter((i) => onDay(date, i)).sort(order)).map<PageEvent>((i) => ({
			key: keyOf(i),
			title: i.title,
			time: i.allDay ? null : time(i.start),
			location: i.location,
			who: who(i.feed),
			past: date === today && !i.allDay && (i.end ?? i.start).getTime() <= now.getTime()
		}));
		days.push({
			date, meals: meals.filter((m) => m.date === date),
			weekday: fmt(date, { weekday: 'short' }),
			day: Number(date.slice(8)),
			label: fmt(date, { weekday: 'long', day: 'numeric', month: 'long' }),
			today: date === today,
			past: date < today,
			events
		});
	}
	return { connected: cal.connected, error: cal.error, days };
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
	return {
		connected: got.connected,
		error: got.error,
		label: fmt(first, { month: 'long', year: 'numeric' }),
		prev: step(-1),
		next: step(1),
		current: first === monthStart(today),
		selected,
		cells: got.days.map((d) => ({ ...d, inMonth: d.date.slice(0, 7) === first.slice(0, 7) })),
		day: got.days.find((d) => d.date === selected)!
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

	const who = whoIs(db);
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
