import type { DB } from '../db';
import { boardKids, type BoardKid } from './board';
import { calendarView, type CalEvent } from './calendar';
import { activePlan, firstBaby, planDay } from './plan';
import { wallTodo, type WallTodo } from './lists';
import { env } from '../env';
import { addDays, displayDate, localParts } from './time';
import { plannedMeals, type Meal } from './recipes';
import { weatherCache, type WallWeather } from '../weather';

// Home (ADR-59) keeps the first two tasks. Tasks has the full list.
export const HOME_DUE_ROWS = 2;
/** From 5 pm Home also shows tomorrow's events. */
export const EVENING_FROM = 17 * 60;

/**
 * Where the day is, from the routines' own windows:
 * `routine` a child's routine is running, `day` one is still to come today,
 * `evening` none is left today (tomorrow's events show).
 */
export type HomePhase = 'routine' | 'day' | 'evening';

export interface HomeBaby {
	name: string;
	icon: string;
	plan: string;
	/** The timer running now ("Sleep"), with when it started (ISO) for a live counter. */
	running: { stepId: number; title: string; icon: string | null; since: string } | null;
	/** The next step: a timer is started here, anything else is ticked. */
	next: { stepId: number; title: string; icon: string | null; time: string | null; estimate: boolean; timer: boolean } | null;
	/** The last step ticked today that is not a timer ("Milk"), for "2 h 10 ago". */
	last: { title: string; at: string } | null;
	done: number;
	total: number;
}

export interface HomeView {
	date: string;
	dateLabel: string;
	greeting: string;
	tz: string;
	phase: HomePhase;
	weather: WallWeather | null;
	kids: BoardKid[];
	baby: HomeBaby | null;
	calendar: { connected: boolean; error: string | null; today: CalEvent[]; tomorrow: CalEvent[] | null };
	meals: Meal[];
	tomorrowMeals: Meal[];
	due: WallTodo[];
	dueMore: number;

}

export function homePhase(kids: BoardKid[]): HomePhase {
	if (kids.some((k) => k.routine?.state === 'now')) return 'routine';
	if (kids.length === 0 || kids.some((k) => k.routine || k.next)) return 'day';
	return 'evening';
}

export function greeting(hour: number): string {
	return hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function homeBaby(db: DB, date: string, now: Date, tz: string): HomeBaby | null {
	const b = firstBaby(db);
	const plan = b && activePlan(db, b.id);
	if (!b || !plan) return null;
	const day = planDay(db, plan, date, now, tz);
	const last = day.rows
		.filter((r) => r.done && !r.timer && r.completedAt)
		.sort((x, y) => Date.parse(y.completedAt!) - Date.parse(x.completedAt!))[0];
	return {
		name: b.name,
		icon: b.icon,
		plan: plan.name,
		running: day.running?.completedAt ? { stepId: day.running.id, title: day.running.title, icon: day.running.icon, since: day.running.completedAt } : null,
		next: day.next ? { stepId: day.next.id, title: day.next.title, icon: day.next.icon, time: day.next.time, estimate: day.next.estimate, timer: day.next.timer } : null,
		last: last ? { title: last.title, at: last.completedAt! } : null,
		done: day.rows.filter((r) => r.done).length,
		total: day.rows.length
	};
}

export function homeView(db: DB, opts: { dir?: string; tz?: string; now?: Date; rollover?: number } = {}): HomeView {
	const tz = opts.tz ?? env().TZ_HOUSEHOLD;
	const now = opts.now ?? new Date();
	const date = displayDate(now, tz, opts.rollover);
	const local = localParts(now, tz);
	const kids = boardKids(db, date, now, tz);
	const phase = homePhase(kids);

	const cal = calendarView(opts.dir, tz, now, 1);
	const today = cal.today.filter((e) => !e.past);
	// Tomorrow shows from 5 pm, once the day's routines are over, or when nothing is left today.
	const tomorrow = phase === 'evening' || local.minutes >= EVENING_FROM || today.length === 0 ? (cal.upcoming[0]?.events ?? []) : null;

	const todo = wallTodo(db, now, tz);
	const due = todo.slice(0, HOME_DUE_ROWS);

	return {
		date,
		dateLabel: new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(now),
		greeting: greeting(Math.floor(local.minutes / 60)),
		tz,
		phase,
		weather: weatherCache.get(now, tz),
		kids,
		baby: homeBaby(db, date, now, tz),
		meals: plannedMeals(db, local.date),
		tomorrowMeals: tomorrow ? plannedMeals(db, addDays(local.date, 1)) : [],
		calendar: { connected: cal.connected, error: cal.error, today, tomorrow },
		due,
		dueMore: todo.filter((i) => !i.done).length - due.filter((i) => !i.done).length
	};
}
