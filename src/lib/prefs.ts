// Per-phone Planner preferences, kept in localStorage and applied as attributes on <html>.
// src/app.html applies both before first paint; these helpers change them from the Settings page.

const SETUP_KEY = 'fh-setup';

function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null; // private mode: fall back to the default
	}
}

function write(key: string, value: string | null) {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		/* private mode: still applies for this visit */
	}
}

/** "Show setup tools on this phone": the day-type chips, Members and Schedule. */
export function getSetup(): boolean {
	return read(SETUP_KEY) === 'on';
}

export function setSetup(on: boolean) {
	const root = document.documentElement;
	if (on) root.dataset.setup = 'on';
	else delete root.dataset.setup;
	write(SETUP_KEY, on ? 'on' : null);
}

/** Kid view on this tablet: when set, opening the Planner goes straight to /planner/kids (app.html). */
export const KIDS_KEY = 'fh-kids';
