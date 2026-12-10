import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { env } from '$lib/server/env';
import { calendarQuery, monthPage, weekPage } from '$lib/server/domain/calendar-page';

// The Calendar tab (ADR-45): a week (default) or a month of the wall's calendars (ADR-19), with
// each child's day type. Read only.
export const load: PageServerLoad = ({ url }) => {
	const { view, date, step } = calendarQuery.parse(Object.fromEntries(url.searchParams));
	const opts = { dir: env().CALENDAR_DIR, tz: env().TZ_HOUSEHOLD, date };
	return view === 'month' ? { view: 'month' as const, month: monthPage(db(), opts) } : { view: 'week' as const, week: weekPage(db(), opts), stepped: step === '1' };
};
