import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { env } from '$lib/server/env';
import { searchPage, searchQuery, SEARCH_PAST, SEARCH_PAST_MAX } from '$lib/server/domain/calendar-page';

// Search the wall's calendars, past and coming (ADR-45). A plain GET form: `?q=`.
export const load: PageServerLoad = ({ url }) => {
	const { q, n } = searchQuery.parse(Object.fromEntries(url.searchParams));
	return { search: searchPage(db(), { dir: env().CALENDAR_DIR, tz: env().TZ_HOUSEHOLD, q, pastLimit: n }), nextLimit: n < SEARCH_PAST_MAX ? Math.min(n + SEARCH_PAST, SEARCH_PAST_MAX) : null };
};
