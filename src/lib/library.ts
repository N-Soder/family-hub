import { z } from 'zod';

const key = 'fh-library-opened';
const detail = z.string().regex(/^\/planner\/(notes|recipes|gifts(?:\/idea)?)\/[1-9]\d*$/);
const history = z.array(detail).max(12);

export function recentPaths(): string[] {
	try {
		return history.parse(JSON.parse(localStorage.getItem(key) ?? '[]'));
	} catch {
		return [];
	}
}

export function rememberOpened(path: string) {
	if (!detail.safeParse(path).success) return;
	try {
		const paths = [path, ...recentPaths().filter((p) => p !== path)];
		localStorage.setItem(key, JSON.stringify(paths.slice(0, 12)));
	} catch {
		// Storage may be disabled. Collections and search remain usable.
	}
}

export interface LibraryItem {
	href: string;
	title: string;
	subtitle: string;
	kind: 'note' | 'gift' | 'cooking';
	keywords: string;
}

export function libraryRows(items: LibraryItem[], query: string, paths: string[]) {
	const q = query.trim().toLowerCase();
	if (!q) {
		const byPath = new Map(items.map((item) => [item.href, item]));
		return paths.flatMap((path) => byPath.get(path) ?? []).slice(0, 3);
	}
	const words = q.split(/\s+/);
	return items.filter((item) => {
		const text = `${item.title} ${item.keywords}`.toLowerCase();
		return words.every((word) => text.includes(word));
	});
}
