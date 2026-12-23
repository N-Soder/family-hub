<script lang="ts">
	import { enhance } from '$app/forms';
	import { keep } from '$lib/enhance';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import PlanCard from '$lib/components/PlanCard.svelte';
	import type { PageProps } from './$types';
	import { personTone, toneAt } from '$lib/tones';
	let { data, form }: PageProps = $props();

	// One person at a time; each phone remembers who was picked last.
	const PICK_KEY = 'fh-routines-member';
	let picked = $state<number | null>(null);
	const current = $derived(data.board.find((b) => b.member.id === picked)?.member.id ?? data.board[0]?.member.id ?? null);
	function pick(id: number) {
		picked = id;
		try {
			localStorage.setItem(PICK_KEY, String(id));
		} catch {
			/* private mode: just not remembered */
		}
	}

	// Live: wall taps and other Planner sessions refresh this board.
	onMount(() => {
		try {
			const saved = Number(localStorage.getItem(PICK_KEY));
			if (saved) picked = saved;
		} catch {
			/* no storage: first member */
		}
		const es = new EventSource('/api/events');
		es.addEventListener('change', () => invalidateAll());
		return () => es.close();
	});
	const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '');
	/** "18:30" → "6:30", with "pm" on the end time only: "6:30 – 9:00 pm". */
	const clock = (t: string) => {
		const [h, m] = t.split(':').map(Number);
		return { text: `${h % 12 || 12}:${String(m).padStart(2, '0')}`, pm: h >= 12 };
	};
	const span = (a: string, b: string) => {
		const [x, y] = [clock(a), clock(b)];
		const ap = (pm: boolean) => (pm ? 'pm' : 'am');
		return x.pm === y.pm ? `${x.text} – ${y.text} ${ap(y.pm)}` : `${x.text} ${ap(x.pm)} – ${y.text} ${ap(y.pm)}`;
	};
	type Board = (typeof data.board)[number];
	/** The routine on the wall now, else every routine today. */
	const progress = (b: Board) => {
		if (b.plan) return { done: b.plan.rows.filter((r) => r.done).length, total: b.plan.rows.length };
		const rs = b.routines.some((r) => r.running) ? b.routines.filter((r) => r.running) : b.routines;
		const steps = rs.flatMap((r) => r.steps);
		return { done: steps.filter((s) => s.completedAt).length, total: steps.length };
	};
	const RING = 2 * Math.PI * 24;
</script>

<div class="eyebrow">{data.dateLabel}</div>
<div class="spread"><h1>Routines</h1><a class="button ghost kidlink" href="/planner/kids"><Glyph name="star" size={18} />Kid view</a></div>
{#if form?.notice}<p class="muted" role="status">{form.notice}</p>{/if}
{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if data.board.length > 1}
	<div class="who-pick" role="tablist" aria-label="Whose routines">
		{#each data.board as b, mi (b.member.id)}
			{@const p = progress(b)}
			<button role="tab" class="pick tone-{personTone(mi)}" aria-selected={current === b.member.id} onclick={() => pick(b.member.id)}>
				<span class="mini"><Glyph name={b.member.icon} size={20} /></span>
				{b.member.name}
				{#if p.total}<span class="count">{p.done}/{p.total}</span>{/if}
			</button>
		{/each}
	</div>
{/if}

{#each data.board as b, mi (b.member.id)}
	{@const p = progress(b)}
	{#if b.member.id === current}
	<section class="member split" role="tabpanel">
		<div class="side">
		<div class="card who tone-{personTone(mi)}">
			<span class="avatar"><Glyph name={b.member.icon} size={32} /></span>
			<div class="name">
				<h2>{b.member.name}</h2>
				{#if b.member.kind === 'baby'}
					{#if b.plan}<span class="muted">{b.plan.template.name}</span>{/if}
				{:else if b.dayType}<span class="pill day"><Glyph name={b.dayType.glyph} size={16} />{b.dayType.name} day</span>{/if}
			</div>
			{#if p.total}
				<div class="ring" role="img" aria-label={`${p.done} of ${p.total} steps done`}>
					<svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true"
						><circle cx="29" cy="29" r="24" class="track" /><circle
							cx="29"
							cy="29"
							r="24"
							class="fill"
							stroke-dasharray={`${(RING * p.done) / p.total} ${RING}`}
							transform="rotate(-90 29 29)"
						/></svg
					>
					<span>{p.done}/{p.total}</span>
				</div>
			{/if}
		</div>

		{#if b.member.kind !== 'baby'}
		<form method="POST" action="?/override" use:enhance={keep()} class="setup today">
			<input type="hidden" name="memberId" value={b.member.id} />
			<span class="label">Today is</span>
			<div class="choices">
				{#each data.dayTypes as dt, ti (dt.id)}
					{@const on = b.dayType?.id === dt.id}
					{@const usual = b.usualDayTypeId === dt.id}
					<!-- Tapping the usual type, or the current pick, goes back to the calendar or the weekly pattern. -->
					<button class="choice tone-{toneAt(ti + 1)}" name="dayTypeId" value={on || usual ? '' : dt.id} aria-pressed={on}>
						<Glyph name={dt.glyph} size={18} />
						{dt.name}
						{#if usual}<span class="note">{b.calendarDay ? 'calendar' : 'usual'}</span>{/if}
					</button>
				{/each}
			</div>
			{#if b.override}
				<p class="muted changed">Changed for today only. Tomorrow follows <a href="/planner/schedule">the week</a> again.</p>
			{:else if b.calendarDay}
				<p class="muted changed">Set by the calendar (“{b.calendarDay.title}”).</p>
			{/if}
		</form>
		{/if}
		</div>

		<div class="main">
		{#if b.member.kind === 'baby'}
			{#if b.plan}
				<PlanCard plan={b.plan} {form} />
			{:else}
				<p class="muted">No day plan yet. <a href={`/planner/members/${b.member.id}`}>Add one</a>.</p>
			{/if}
		{:else}
		{#each b.routines as r (r.occurrence.id)}
			<div class="rhead">
				<h3>{r.template.name}</h3>
				<span class="muted">{span(r.template.windowStart, r.template.windowEnd)}</span>
				{#if r.running}<span class="pill live tone-1"><span class="dot"></span>On the wall now</span>{/if}
				<!-- ADR-52: a surprise rainbow "All done!" star. Phones only, so it never shows on the kids' tablet. -->
				{#if b.member.kind === 'child'}
					<form method="POST" action="?/rainbow" use:enhance={keep()} class="rainbow-form">
						<input type="hidden" name="occurrenceId" value={r.occurrence.id} />
						<button class="rainbow" class:on={r.occurrence.rainbow} name="on" value={r.occurrence.rainbow ? '0' : '1'} aria-pressed={r.occurrence.rainbow}>
							<span class="rb-star" aria-hidden="true"></span>{r.occurrence.rainbow ? 'Rainbow star on' : 'Rainbow star'}
						</button>
					</form>
					<form method="POST" action="?/christmas" use:enhance={keep()} class="rainbow-form christmas-form">
						<input type="hidden" name="occurrenceId" value={r.occurrence.id} />
						<button class="rainbow christmas" class:on={r.occurrence.christmas} name="on" value={r.occurrence.christmas ? '0' : '1'} aria-pressed={r.occurrence.christmas}>
							<span class="rb-star" aria-hidden="true"></span>{r.occurrence.christmas ? 'Christmas star on' : 'Christmas star'}
						</button>
					</form>
				{/if}
			</div>
			<ul class="card steps">
				{#each r.steps as s, si (s.id)}
					<li class:done={s.completedAt}>
						<form method="POST" action="?/toggle" use:enhance={keep()}>
							<input type="hidden" name="stepId" value={s.id} />
							<input type="hidden" name="done" value={s.completedAt ? '0' : '1'} />
							<button class="tick-mark" aria-pressed={Boolean(s.completedAt)} aria-label={`${s.completedAt ? 'Untick' : 'Tick'} ${s.titleSnapshot}`} data-step={s.titleSnapshot}>
								<Glyph name="check" size={16} />
							</button>
						</form>
						<span class="chip tone-{toneAt(si)}"><Glyph name={s.iconSnapshot} size={26} /></span>
						<span class="title">
							<span class="t">{s.titleSnapshot}</span>
							{#if s.completedAt}<span class="muted when">{fmt(s.completedAt)} · {s.completedBy}</span>{/if}
						</span>
					</li>
				{:else}
					<li class="muted quiet">No steps today.</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">No routines today.</p>
		{/each}
		{/if}
		</div>
	</section>
	{/if}
{:else}
	<p class="muted">No members yet. <a href="/planner/members">Add one</a>.</p>
{/each}

<style>
	.rainbow-form {
		margin-left: auto;
	}
	.christmas-form { margin-left: 0; }
	.rainbow {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 4px 14px 4px 10px;
		border-radius: var(--radius-pill);
		border: 1.5px solid var(--line-strong);
		background: var(--card);
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.rainbow.on {
		color: var(--ink);
		border-color: var(--ink);
		font-weight: 600;
	}
	.rb-star {
		width: 20px;
		height: 20px;
		background: var(--line-strong);
		mask: var(--star-mask) center / contain no-repeat;
		-webkit-mask: var(--star-mask) center / contain no-repeat;
	}
	.rainbow.on .rb-star {
		background: var(--rainbow);
	}
	.christmas.on .rb-star { background: linear-gradient(135deg, #bc2635 0 35%, #f4c64c 35% 65%, #23834e 65%); }
	/* Not on a tablet or a computer, so the kids never see it (ADR-52). */
	@media (min-width: 641px) {
		.rainbow-form {
			display: none;
		}
	}
	.kidlink {
		min-height: 44px;
		box-sizing: border-box;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		background: var(--card);
		color: var(--ink);
		border-color: var(--line-strong);
		--glyph-bg: var(--sun);
		--glyph-bg-opacity: 0.8;
	}
	.who-pick {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 0 0 16px;
	}
	.pick {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding: 6px 16px 6px 6px;
		border-radius: var(--radius-pill);
		border: 1.5px solid var(--line-strong);
		background: var(--card);
		color: var(--ink);
		font-weight: 600;
	}
	.pick[aria-selected='true'] {
		background: var(--ink);
		border-color: var(--ink);
		color: var(--card);
	}
	.mini {
		width: 34px;
		height: 34px;
		border-radius: var(--radius-round);
		display: grid;
		place-items: center;
		background: var(--tone);
		color: var(--card);
		--glyph-bg: var(--card);
		--glyph-bg-opacity: 0.45;
	}
	.count {
		font-size: var(--text-sm);
		font-weight: 500;
		opacity: 0.75;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 14px;
		margin: 0;
	}
	.avatar {
		flex: none;
		width: 58px;
		height: 58px;
		border-radius: var(--radius-round);
		display: grid;
		place-items: center;
		background: var(--tone);
		color: var(--card);
		--glyph-bg: var(--card);
		--glyph-bg-opacity: 0.45;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	.name h2 {
		margin: 0 0 4px;
		font-size: var(--text-lg);
		line-height: 1.1;
	}
	.day {
		--glyph-bg: var(--tone);
	}
	.ring {
		position: relative;
		flex: none;
		width: 58px;
		height: 58px;
	}
	.ring svg circle {
		fill: none;
		stroke-width: 7;
	}
	.ring .track {
		stroke: var(--line);
	}
	.ring .fill {
		stroke: var(--accent);
		stroke-linecap: round;
		transition: stroke-dasharray 0.3s ease;
	}
	.ring span {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-weight: 700;
		font-size: var(--text-sm);
	}
	.today {
		margin: 14px 4px 0;
	}
	.today .label {
		display: block;
		font-weight: 600;
		font-size: var(--text-sm);
		color: var(--muted);
		margin-bottom: 6px;
	}
	.changed {
		font-size: var(--text-sm);
		margin: 6px 0 0;
	}
	.rhead {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 10px;
		margin: 24px 4px 10px;
	}
	.rhead h3 {
		margin: 0;
		font-family: var(--serif);
		font-variation-settings: 'SOFT' 100, 'WONK' 1;
		font-weight: 650;
		font-size: var(--text-lg);
	}
	.live {
		margin-left: auto;
		align-self: center;
	}
	.dot {
		width: 7px;
		height: 7px;
		border-radius: var(--radius-round);
		background: var(--tone);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 4px 14px;
	}
	.steps li {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
	}
	.steps li + li {
		border-top: 1px solid var(--line);
	}
	.steps form {
		margin: 0;
	}
	.title {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.t {
		font-size: var(--text-md);
		font-weight: 600;
	}
	li.done .t {
		font-weight: 500;
		color: var(--muted);
		text-decoration: line-through;
		text-decoration-color: var(--accent);
		text-decoration-thickness: 2px;
	}
	.when {
		font-size: var(--text-sm);
	}
	/* Tablet: who and today's type on the left, the routines beside them. */
	.side > :global(.card) {
		margin-bottom: 0;
	}
	@media (min-width: 641px) {
		.member {
			align-items: start;
		}
		.side {
			position: sticky;
			top: 12px;
		}
		.main > .rhead:first-child {
			margin-top: 0;
		}
	}
	.quiet {
		padding: 14px 0;
	}
</style>
