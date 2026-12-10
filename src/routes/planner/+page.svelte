<script lang="ts">
	import { enhance } from '$app/forms';
	import { keep } from '$lib/enhance';
	import { listUrl } from '$lib/lists-side';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();

	// Home (ADR-38): the day at a glance. Cards follow the day: a running routine leads; before
	// one, the weather and today's events lead; once the routines are over, tomorrow shows.
	const h = $derived(data.home);
	type Section = 'now' | 'today' | 'weather' | 'todo' | 'lists' | 'week';
	const ORDER: Record<typeof h.phase, Section[]> = {
		routine: ['now', 'today', 'weather', 'todo', 'lists', 'week'],
		day: ['weather', 'today', 'now', 'todo', 'lists', 'week'],
		evening: ['now', 'today', 'weather', 'todo', 'lists', 'week']
	};
	const sections = $derived(ORDER[h.phase]);
	// From tablet width two columns: the day (now, today, weather) beside the things to do (to do,
	// lists and notes, the week). Phones read the left column, then the right.
	const DAY: Section[] = ['now', 'today', 'weather'];
	const left = $derived(sections.filter((s) => DAY.includes(s)));
	const right = $derived(sections.filter((s) => !DAY.includes(s)));
	const hasRight = $derived(h.due.length > 0 || h.lists.length > 0 || h.notes.length > 0 || h.calendar.connected);
	// First child marigold, then teal, plum, sky, tomato (as on Routines).
	const KID_TONES = [2, 1, 3, 4, 0];

	let now = $state(Date.now());
	onMount(() => {
		const t = setInterval(() => (now = Date.now()), 30_000);
		const refresh = setInterval(() => void invalidateAll(), 5 * 60_000); // routine windows, past events
		const es = new EventSource('/api/events');
		es.addEventListener('change', () => invalidateAll());
		return () => {
			clearInterval(t);
			clearInterval(refresh);
			es.close();
		};
	});

	/** "35 min", "2 h 10". */
	const ago = (iso: string) => {
		const min = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
		return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}`;
	};
	const RING = 2 * Math.PI * 17;
	const kidsShown = $derived(h.kids.filter((k) => k.routine || k.next));
	const hasNow = $derived(kidsShown.length > 0 || h.baby !== null);
</script>

<!-- Nothing for the right column (no to-dos, lists, notes or calendar): one reading column. -->
<div class:narrow={!hasRight}>
	<div class="eyebrow">{h.dateLabel}</div>
	<h1>{h.greeting}</h1>
	{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}

	<div class="home" class:cols-2={hasRight}>
		<div class="col">
			{#each left as s (s)}{@render card(s)}{/each}
		</div>
		{#if hasRight}
			<div class="col">
				{#each right as s (s)}{@render card(s)}{/each}
			</div>
		{/if}
	</div>
</div>

{#snippet card(s: Section)}
	{#if s === 'weather' && h.weather}
		{@const w = h.weather}
		<section class="card weather tone-4" aria-label="Weather">
			<div class="wnow">
				<Glyph name={w.icon} size={44} label={w.label} />
				<div>
					<div class="temp">{Math.round(w.temp)}°</div>
					<div class="wline">
						{w.label}{#if w.high !== null && w.low !== null}{` · ${Math.round(w.low)}–${Math.round(w.high)}°`}{/if}{#if w.rain}<br />{w.rain}{/if}
					</div>
				</div>
			</div>
			{#if w.blocks}
				<ol class="blocks">
					{#each w.blocks as b (b.name)}
						<li>
							<span class="bname">{b.name}</span>
							<Glyph name={b.icon} size={22} label={b.label} />
							<b>{Math.round(b.temp)}°</b>
							{#if b.rain}<span class="chip-s">{b.rain.pct}%</span>{/if}
						</li>
					{/each}
				</ol>
			{/if}
		</section>
	{:else if s === 'now' && hasNow}
		<section class="card now" aria-labelledby="h-now">
			<div class="head"><h2 id="h-now">{h.phase === 'evening' ? 'Tonight' : 'Now'}</h2><a href="/planner/routines">Routines</a></div>
			<ul class="rows">
				{#each kidsShown as k, ki (k.id)}
					{@const r = k.routine}
					{@const next = r?.steps.find((x) => !x.done)}
					<li class="kid tone-{KID_TONES[ki % 5]}">
						<a class="who" href="/planner/routines">
							<span class="ring">
								<svg viewBox="0 0 40 40" aria-hidden="true"
									><circle cx="20" cy="20" r="17" class="track" /><circle
										cx="20"
										cy="20"
										r="17"
										class="fill"
										stroke-dasharray={RING}
										stroke-dashoffset={r && r.total ? RING * (1 - r.done / r.total) : RING}
									/></svg
								>
								<Glyph name={k.icon} size={20} />
							</span>
							<span class="txt">
								<span class="nm">{k.name}{#if r}{` · ${r.name}`}{/if}</span>
								<span class="sub">
									{#if r && r.state === 'soon'}{`Starts ${r.window.split(' – ')[0]}${next ? ` · first: ${next.title}` : ''}`}
									{:else if next}{`Next: ${next.title} · ${r?.done}/${r?.total}`}
									{:else if r}{`All done${k.next ? ` · ${k.next.name} at ${k.next.start}` : ''}`}
									{:else if k.next}{`${k.next.name} at ${k.next.start}`}{/if}
								</span>
							</span>
						</a>
						{#if next && r?.state === 'now'}
							<form method="POST" action="?/step" use:enhance={keep()}>
								<input type="hidden" name="stepId" value={next.id} />
								<input type="hidden" name="done" value="1" />
								<button class="act" aria-label={`${next.title} done`}><Glyph name="check" size={18} />Done</button>
							</form>
						{/if}
					</li>
				{/each}
				{#if h.baby}
					{@const b = h.baby}
					<li class="kid tone-3">
						<a class="who" href="/planner/routines">
							<span class="ring solo"><Glyph name={b.running?.icon ?? b.icon} size={20} /></span>
							<span class="txt">
								<span class="nm">{b.name}{#if b.running}{` · ${b.running.title.toLowerCase()} ${ago(b.running.since)}`}{/if}</span>
								<span class="sub">
									{[b.last ? `${b.last.title} ${ago(b.last.at)} ago` : '', b.next && !b.running ? `next ${b.next.title}${b.next.time ? ` ${b.next.estimate ? '~' : ''}${b.next.time}` : ''}` : ''].filter(Boolean).join(' · ') || `${b.done}/${b.total} today`}
								</span>
							</span>
						</a>
						{#if b.running}
							<form method="POST" action="?/timer" use:enhance={keep()}>
								<input type="hidden" name="stepId" value={b.running.stepId} />
								<input type="hidden" name="op" value="stop" />
								<input type="hidden" name="ago" value="0" />
								<button class="act">Stop</button>
							</form>
						{:else if b.next?.timer}
							<form method="POST" action="?/timer" use:enhance={keep()}>
								<input type="hidden" name="stepId" value={b.next.stepId} />
								<input type="hidden" name="op" value="start" />
								<input type="hidden" name="ago" value="0" />
								<button class="act">Start</button>
							</form>
						{:else if b.next}
							<form method="POST" action="?/step" use:enhance={keep()}>
								<input type="hidden" name="stepId" value={b.next.stepId} />
								<input type="hidden" name="done" value="1" />
								<button class="act" aria-label={`${b.next.title} done`}><Glyph name="check" size={18} />{b.next.title}</button>
							</form>
						{/if}
					</li>
				{/if}
			</ul>
		</section>
	{:else if s === 'now'}
		<!-- No routine running or coming up: Routines is still one tap from Home (ADR-43). -->
		<section class="card" aria-label="Routines">
			<ul class="links">
				<li>
					<a href="/planner/routines" class="tone-2">
						<span class="ico"><Glyph name="sun" size={20} /></span>
						<span class="nm">Routines</span>
						<span class="muted">Today's checklists</span>
					</a>
				</li>
			</ul>
		</section>
	{:else if s === 'today'}
		<section class="card" aria-labelledby="h-today">
			<div class="head"><h2 id="h-today">Today</h2><a href="/planner/calendar">Calendar</a></div>
			{#if !h.calendar.connected}
				<p class="muted">No calendar connected. Add one in Tesserae (Settings → Calendar).</p>
			{:else}
				{#if h.calendar.today.length}
					<ul class="events">
						{#each h.calendar.today as e, i (i)}
							<li><span class="tm">{e.time ?? 'All day'}</span><span>{e.title}{#if e.location}<span class="muted">{` · ${e.location}`}</span>{/if}</span></li>
						{/each}
					</ul>
				{:else}
					<p class="muted">Nothing else on today.</p>
				{/if}
				{#if h.calendar.tomorrow}
					<h3 class="sub-h">Tomorrow</h3>
					{#if h.calendar.tomorrow.length}
						<ul class="events">
							{#each h.calendar.tomorrow as e, i (i)}
								<li><span class="tm">{e.time ?? 'All day'}</span><span>{e.title}</span></li>
							{/each}
						</ul>
					{:else}
						<p class="muted">Nothing on tomorrow.</p>
					{/if}
				{/if}
				{#if h.calendar.error}<p class="muted small">Some calendars did not load: {h.calendar.error}</p>{/if}
			{/if}
		</section>
	{:else if s === 'todo' && h.due.length}
		<section class="card" aria-labelledby="h-todo">
			<div class="head"><h2 id="h-todo">To do</h2><a href="/planner/tasks">Tasks</a></div>
			<ul class="todo">
				{#each h.due as i (i.id)}
					<li>
						<form method="POST" action="?/item" use:enhance={keep()}>
							<input type="hidden" name="itemId" value={i.id} />
							<button class="item" aria-pressed={i.done}>
								<span class="tick-mark"><Glyph name="check" size={16} /></span>
								<span class="ttl">{i.title}</span>
								{#if i.due}<span class="due-label" class:late={i.late}>{i.due}</span>{/if}
							</button>
						</form>
					</li>
				{/each}
			</ul>
			{#if h.dueMore > 0}<a class="more" href="/planner/tasks">{h.dueMore} more</a>{/if}
		</section>
	{:else if s === 'lists' && (h.lists.length || h.notes.length)}
		<section class="card" aria-labelledby="h-lists">
			<div class="head"><h2 id="h-lists">Lists and notes</h2></div>
			<ul class="links">
				{#each h.lists as l, li (l.id)}
					<li>
						<a href={listUrl(l)} class="tone-{li % 5}">
							<span class="ico"><Glyph name={l.icon} size={20} /></span>
							<span class="nm">{l.name}</span>
							<span class="muted">{l.open ? `${l.open} item${l.open === 1 ? '' : 's'}` : 'Empty'}</span>
						</a>
					</li>
				{/each}
				{#each h.notes as n (n.id)}
					<li>
						<a href={`/planner/notes/${n.id}`} class="tone-2">
							<span class="ico"><Glyph name="note" size={20} /></span>
							<span class="nm">{n.title || n.preview || 'Untitled note'}</span>
							<span class="muted">{n.edited}</span>
						</a>
					</li>
				{/each}
			</ul>
			{#if h.listsMore || h.notesMore}
				<p class="more-row">
					{#if h.listsMore}<a href="/planner/lists">{h.listsMore} more list{h.listsMore === 1 ? '' : 's'}</a>{/if}
					{#if h.notesMore}<a href="/planner/notes">{h.notesMore} more note{h.notesMore === 1 ? '' : 's'}</a>{/if}
				</p>
			{/if}
		</section>
	{:else if s === 'week' && h.calendar.connected}
		<section class="card" aria-labelledby="h-week">
			<div class="head"><h2 id="h-week">This week</h2><a href="/planner/calendar">Calendar</a></div>
			<a class="week" href="/planner/calendar" aria-label="Open the calendar">
				{#each h.week as d (d.date)}
					{@const n = d.events.length + d.more}
					<span class="day" class:today={d.today} class:past={d.past}>
						<span class="wd">{d.weekday.slice(0, 1)}</span>
						<b>{d.day}</b>
						<span class="dots" aria-label={`${n} event${n === 1 ? '' : 's'}`}>{#each Array(Math.min(n, 4)) as _, j (j)}<i></i>{/each}</span>
					</span>
				{/each}
			</a>
		</section>
	{/if}
{/snippet}

<style>
	h1 {
		margin-bottom: 0.8rem;
	}
	/* Each column is a stack of cards; .cols-2 puts the two side by side from tablet width. */
	.col {
		display: grid;
		gap: 14px;
		align-content: start;
	}
	.col > .card {
		margin: 0;
	}
	@media (min-width: 1024px) {
		.col {
			gap: 20px;
		}
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		margin-bottom: 4px;
	}
	.head h2 {
		margin: 0;
	}
	/* Card links: accent text, no box. A 44 px tap area that does not make the card taller. */
	.head a,
	.more,
	.more-row a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-weight: 600;
		font-size: var(--text-sm);
		text-decoration: none;
	}
	.head a {
		margin: -8px -10px -8px 0;
		padding: 0 10px;
	}
	.more,
	.more-row {
		margin: 0 0 -10px;
	}
	.more-row {
		display: flex;
		gap: 20px;
	}
	.small {
		font-size: var(--text-sm);
	}
	ul,
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	/* Weather: now, then the wall's four blocks (ADR-36). */
	.weather {
		background: var(--tone-soft);
		color: var(--tone-ink);
		display: grid;
		gap: 12px;
		--glyph-bg: var(--tone);
		--glyph-bg-opacity: 0.35;
	}
	.wnow {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.temp {
		font-family: var(--serif);
		font-size: var(--text-xl);
		font-weight: 650;
		line-height: 1;
	}
	.wline {
		font-size: var(--text-sm);
	}
	.blocks {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 6px;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.blocks li {
		display: grid;
		justify-items: center;
		gap: 2px;
		padding: 6px 0;
		border-radius: var(--radius-md);
		background: var(--card);
		color: var(--ink);
	}
	.bname {
		font-size: var(--text-xs);
		color: var(--muted);
	}
	.chip-s {
		font-size: var(--text-xs);
		color: var(--sky-ink);
	}

	/* Now: one row per child (and the baby), the next step ticked in place. */
	.rows {
		display: grid;
		gap: 10px;
	}
	.kid {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.who {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		color: inherit;
		text-decoration: none;
	}
	.ring {
		position: relative;
		flex: none;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		color: var(--tone-ink);
		--glyph-bg: var(--tone);
		--glyph-bg-opacity: 0.5;
	}
	.ring svg {
		position: absolute;
		inset: 0;
		transform: rotate(-90deg);
	}
	.ring .track {
		fill: none;
		stroke: var(--tone-soft);
		stroke-width: 4;
	}
	.ring .fill {
		fill: none;
		stroke: var(--tone);
		stroke-width: 4;
		stroke-linecap: round;
	}
	.ring.solo {
		background: var(--tone-soft);
		border-radius: var(--radius-round);
	}
	.txt {
		display: grid;
		min-width: 0;
	}
	.nm {
		font-weight: 600;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sub {
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.act {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		box-sizing: border-box;
		min-height: 44px;
		padding: 8px 14px;
		background: var(--tone);
		border-color: var(--tone);
		color: var(--card);
		white-space: nowrap;
		max-width: 9.5rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Calendar */
	.events {
		display: grid;
		gap: 6px;
	}
	.events li {
		display: grid;
		grid-template-columns: 4.6rem 1fr;
		gap: 8px;
		font-variant-numeric: tabular-nums;
	}
	.tm {
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.sub-h {
		margin: 12px 0 6px;
		font-size: var(--text-xs);
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}

	/* To do: the whole row is the button, as on Lists; hairlines between rows. */
	.todo li + li,
	.links li + li {
		border-top: 1px solid var(--line);
	}
	.todo form {
		margin: 0;
	}
	.item {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding: 2px 0;
		background: none;
		border: 0;
		border-radius: 0;
		color: var(--ink);
		font-weight: 500;
		text-align: left;
		-webkit-tap-highlight-color: transparent;
	}
	/* The circle lines up with the card's text edge; its tap area spills into the padding. */
	.item .tick-mark {
		margin-left: -7px;
	}
	.item[aria-pressed='true'] .ttl {
		text-decoration: line-through;
		color: var(--muted);
	}
	.ttl {
		flex: 1;
		min-width: 0;
	}

	/* Lists and notes: one line each. */
	.links a {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 48px;
		color: var(--ink);
		text-decoration: none;
	}
	.links .ico {
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-round);
		display: grid;
		place-items: center;
		background: var(--tone-soft);
		color: var(--tone-ink);
		--glyph-bg: var(--tone);
		--glyph-bg-opacity: 0.5;
	}
	.links .nm {
		flex: 1;
	}
	.links .muted {
		font-size: var(--text-sm);
		white-space: nowrap;
	}

	/* This week: Mon–Sun with a dot per event (up to four). */
	.week {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 4px;
		text-decoration: none;
		color: var(--ink);
		text-align: center;
	}
	.day {
		display: grid;
		gap: 2px;
		padding: 7px 0 6px;
		border-radius: var(--radius-md);
		background: var(--bg);
		font-variant-numeric: tabular-nums;
	}
	.day.today {
		background: var(--ink);
		color: var(--card);
	}
	.day.past {
		opacity: 0.45;
	}
	.wd {
		font-size: var(--text-xs);
		opacity: 0.75;
	}
	.dots {
		height: 6px;
		display: flex;
		gap: 2px;
		justify-content: center;
	}
	.dots i {
		width: 5px;
		height: 5px;
		border-radius: var(--radius-round);
		background: var(--teal);
	}
	.day.today .dots i {
		background: var(--sun);
	}
</style>
