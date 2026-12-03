<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import CalendarDay from '$lib/components/CalendarDay.svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();

	// Calendar files change when Tesserae refreshes its feeds; the change feed covers taps and
	// edits, so also re-read every few minutes while the page is open.
	onMount(() => {
		const es = new EventSource('/api/events');
		es.addEventListener('change', () => invalidateAll());
		const t = setInterval(() => invalidateAll(), 5 * 60_000);
		return () => {
			es.close();
			clearInterval(t);
		};
	});

	const page = $derived(data.view === 'month' ? data.month : data.week);
	const to = (view: 'week' | 'month', date: string) => (view === 'month' ? `/planner/calendar?view=month&date=${date}` : `/planner/calendar?date=${date}`);
	// The switch keeps the selected date in view.
	const sideHref = (view: 'week' | 'month') => to(view, page.selected);
	const todayHref = $derived(data.view === 'month' ? '/planner/calendar?view=month' : '/planner/calendar');
	const dots = (n: number) => Array(Math.min(n, 3));
</script>

<div class="spread">
	<h1>Calendar</h1>
	<a class="find" href="/planner/calendar/search" aria-label="Search the calendar"><Glyph name="search" size={28} /></a>
</div>

<nav class="side" aria-label="Calendar view">
	<a href={sideHref('week')} class:on={data.view === 'week'} aria-current={data.view === 'week' ? 'page' : undefined} data-sveltekit-replacestate>Week</a>
	<a href={sideHref('month')} class:on={data.view === 'month'} aria-current={data.view === 'month' ? 'page' : undefined} data-sveltekit-replacestate>Month</a>
</nav>

{#if !page.connected}
	<p class="muted">No calendar yet. Calendars added to the wall in Tesserae show up here too.</p>
{/if}

<div class="step">
	<a class="arrow" href={to(data.view, page.prev)} aria-label={`Previous ${data.view}`} data-sveltekit-replacestate data-sveltekit-noscroll><Glyph name="back" size={22} /></a>
	<span class="range" aria-live="polite">{page.label}</span>
	{#if !page.current}<a class="now" href={todayHref} data-sveltekit-replacestate data-sveltekit-noscroll>Today</a>{/if}
	<a class="arrow next" href={to(data.view, page.next)} aria-label={`Next ${data.view}`} data-sveltekit-replacestate data-sveltekit-noscroll><Glyph name="back" size={22} /></a>
</div>

{#if data.view === 'week'}
	<ol class="card week">
		{#each data.week.days as d (d.date)}
			<li
				id={`d-${d.date}`}
				aria-label={d.label}
				class:today={d.today}
				class:past={d.past && data.week.current}
				class:picked={d.date === data.week.selected && !d.today}
			>
				<CalendarDay day={d} />
			</li>
		{/each}
	</ol>
{:else}
	<div class="grid">
		{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as w (w)}<span class="head" aria-hidden="true">{w.slice(0, 1)}</span>{/each}
		{#each data.month.cells as c (c.date)}
			<a
				class="cell"
				class:out={!c.inMonth}
				class:today={c.today}
				class:on={c.date === data.month.selected}
				href={to('month', c.date)}
				aria-current={c.date === data.month.selected ? 'date' : undefined}
				aria-label={[c.label, ...c.cover.map((x) => `${x.name} ${x.dayType}`), `${c.events.length} event${c.events.length === 1 ? '' : 's'}`].join(', ')}
				data-sveltekit-replacestate
				data-sveltekit-noscroll
			>
				<b>{c.day}</b>
				<span class="codes" aria-hidden="true">
					{#if c.cover.length}
						{#each data.month.kids as kid (kid.id)}
							{@const x = c.cover.find((entry) => entry.memberId === kid.id)}
							{#if x}<i class="tone-{x.tone}">{x.code}</i>{:else}<i>–</i>{/if}
						{/each}
					{/if}
				</span>
				<span class="dots">{#each dots(c.events.length) as _, j (j)}<i></i>{/each}</span>
			</a>
		{/each}
	</div>
	{#if data.month.codes.length}
		<p class="key muted">
			{#if data.month.kids.length > 1}<span>In order: {data.month.kids.map((kid) => kid.name).join(', ')}.</span>{/if}
			{#each data.month.codes as c (c.code)}<span><i class="tone-{c.tone}">{c.code}</i> {c.name}</span>{/each}
		</p>
	{/if}
	<section class="card chosen" aria-label={data.month.day.label}>
		<div class="one"><CalendarDay day={data.month.day} /></div>
		<a class="more" href={to('week', data.month.selected)}>Open this week</a>
	</section>
{/if}

{#if page.error}<p class="muted">Some calendars did not load: {page.error}</p>{/if}

<style>
	.find {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin-right: -8px;
		color: var(--accent-ink);
	}
	/* Week · Month: the same plain-word switch as Notes · Gifts (ADR-39). */
	.side {
		display: flex;
		gap: 24px;
		margin: 0 0 6px;
		border-bottom: 1px solid var(--line-strong);
	}
	.side a {
		display: flex;
		align-items: center;
		min-height: 44px;
		margin-bottom: -1px;
		border-bottom: 2.5px solid transparent;
		color: var(--muted);
		text-decoration: none;
		font-weight: 600;
		font-size: 1.05rem;
	}
	.side a.on {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}
	.step {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 8px;
	}
	.arrow {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		color: var(--accent-ink);
	}
	.arrow:first-child {
		margin-left: -10px;
	}
	.arrow.next {
		margin-right: -10px;
	}
	.arrow.next :global(.glyph) {
		transform: scaleX(-1);
	}
	.range {
		flex: 1;
		text-align: center;
		font-weight: 600;
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
	}
	.now {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0 6px;
		text-decoration: none;
		font-weight: 600;
	}
	.week {
		list-style: none;
		margin: 0;
		padding: 2px 12px;
	}
	.week li {
		display: flex;
		gap: 12px;
		padding: 12px 0;
		scroll-margin-top: 16px;
	}
	.week li + li {
		border-top: 1px solid var(--line);
	}
	.week li.past {
		opacity: 0.6;
	}
	.week li.today :global(b),
	.week li.today :global(.wd) {
		color: var(--accent-ink);
	}
	.week li.picked {
		margin: 0 -12px;
		padding-left: 12px;
		padding-right: 12px;
		background: var(--sun-soft);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 3px;
	}
	.head {
		text-align: center;
		font-size: 0.7rem;
		font-weight: 700;
		color: var(--muted);
	}
	.cell {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		min-height: 56px;
		padding: 3px 0;
		border-radius: 10px;
		background: var(--card);
		color: var(--ink);
		text-decoration: none;
	}
	.cell.out {
		opacity: 0.4;
	}
	.cell b {
		font-size: 0.85rem;
		font-weight: 600;
		line-height: 1.2;
		font-variant-numeric: tabular-nums;
	}
	.cell.today b {
		min-width: 1.5em;
		border-radius: 999px;
		background: var(--accent);
		color: var(--on-accent);
		text-align: center;
	}
	.cell.on {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	.codes {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 1px;
		min-height: 15px;
	}
	.codes i,
	.key i {
		font-style: normal;
		font-weight: 700;
		font-size: 0.66rem;
		line-height: 15px;
		padding: 0 3px;
		border-radius: 4px;
		background: var(--tone-soft);
		color: var(--tone-ink);
	}
	.dots {
		display: flex;
		gap: 2px;
		min-height: 5px;
	}
	.dots i {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--ink);
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 10px;
		margin: 8px 0 12px;
		font-size: 0.8rem;
	}
	.chosen {
		margin-top: 12px;
		padding: 12px;
	}
	.one {
		display: flex;
		gap: 12px;
	}
	.more {
		display: flex;
		align-items: center;
		min-height: 44px;
		margin: 4px 0 -10px 50px;
		font-weight: 500;
		text-decoration: none;
	}
</style>
