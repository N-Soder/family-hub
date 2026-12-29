import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seededDb } from '../helpers';
import { backupDb } from '../../src/lib/server/db/backup';
import { boardView } from '../../src/lib/server/domain/board';
import { homeView } from '../../src/lib/server/domain/home';
import { addItem, createList, getItem, setSchedule } from '../../src/lib/server/domain/lists';
import { editedLabel } from '../../src/lib/server/domain/notes';
import { buildPayload } from '../../src/lib/server/domain/render';
import { resetEnv } from '../../src/lib/server/env';
import { todayBoard } from '../../src/lib/server/planner';

const london = 'Europe/London';

function setZone(tz: string) {
	vi.stubEnv('TZ_HOUSEHOLD', tz);
	resetEnv();
}

afterEach(() => {
	vi.unstubAllEnvs();
	resetEnv();
});

describe('household time', () => {
	it('shows the same Morning occurrence on the Planner, Home and Board after the clocks go forward', async () => {
		setZone(london);
		const db = await seededDb();
		// At 05:45 UTC the 06:30 routine has not started on Saturday, but it has on Sunday.
		const before = new Date('2026-03-28T05:45:00Z');
		const now = new Date('2026-03-29T05:45:00Z');
		expect(homeView(db, { now: before }).kids[0].routine?.state).toBe('soon');
		const morning = todayBoard(db, now)[0].routines.find((r) => r.running)!;
		expect(morning.occurrence.localDate).toBe('2026-03-29');
		for (const view of [homeView(db, { now }), boardView(db, { now })]) {
			expect(view.kids[0].routine).toMatchObject({ state: 'now', occurrenceId: morning.occurrence.id });
		}
	});

	it('starts a repeating item from the household date even when it is already tomorrow in Perth', async () => {
		setZone(london);
		const db = await seededDb();
		const now = new Date('2026-03-29T20:30:00Z');
		const list = createList(db, { name: 'Jobs', kind: 'todo', icon: 'hammer' }, now);
		const id = addItem(db, list, 'Water plants', now).itemId;
		setSchedule(db, id, { due: null, repeat: { every: 1, unit: 'day', mode: 'fixed' }, leadDays: null }, now);
		expect(getItem(db, id)?.dueDate).toBe('2026-03-30');
	});

	it('uses the supplied view zone for due labels on all three screens', async () => {
		const db = await seededDb();
		const now = new Date('2026-03-29T20:30:00Z');
		const list = createList(db, { name: 'Jobs', kind: 'todo', icon: 'hammer' }, now);
		const id = addItem(db, list, 'Water plants', now).itemId;
		setSchedule(db, id, { due: '2026-03-29', repeat: null, leadDays: null }, now);
		const opts = { now, tz: london };
		const board = boardView(db, opts);
		const { payload } = buildPayload(db, 'home', { ...opts, screen: 'lists' });
		const expected = expect.objectContaining({ title: 'Water plants', due: 'Today', late: false });
		expect(homeView(db, opts).due).toContainEqual(expected);
		expect(board.todo).toContainEqual(expected);
		expect(board.lists.find((l) => l.id === list)?.items).toContainEqual(expected);
		expect(payload.lists.find((l) => l.id === list)?.items).toContainEqual(expected);
	});

	it('keeps both backups from the repeated hour when the clocks go back', async () => {
		setZone(london);
		const db = await seededDb();
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fh-dst-'));
		try {
			for (const hour of ['00', '01']) {
				backupDb(db.$client, dir, { now: new Date(`2026-10-25T${hour}:30:00Z`) });
			}
			expect(fs.readdirSync(dir).sort()).toEqual(['family-hub-20261025-0130-2.db', 'family-hub-20261025-0130.db']);
		} finally {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});

	it('chooses the date and whether to print a year in the same zone', () => {
		setZone(london);
		expect(editedLabel('2026-03-29T20:30:00Z', new Date('2026-04-15T12:00:00Z'))).toBe('29 Mar');
		setZone('America/New_York');
		expect(editedLabel('2027-01-01T00:30:00Z', new Date('2027-01-15T12:00:00Z'))).toBe('31 Dec 2026');
	});
});
