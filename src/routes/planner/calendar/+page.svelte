<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import CalendarDay from '$lib/components/CalendarDay.svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let recipeId = $state('');
	let adding = $state(false);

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
	// A week arrow only names the week: no day in it is chosen (no tint on its Monday).
	const step = (date: string) => (data.view === 'month' ? to('month', date) : `${to('week', date)}&step=1`);
	// The switch keeps the selected date in view.
	const sideHref = (view: 'week' | 'month') => to(view, page.selected);
	const todayHref = $derived(data.view === 'month' ? '/planner/calendar?view=month' : '/planner/calendar');
	// Tablet cells list this many titles, then "+N".
	const SHOWN = 3;
	const dots = (n: number) => Array(Math.min(n, 3));
</script>

<div class="spread">
	<h1>Calendar</h1>
	<button class="plain add" aria-expanded={adding} onclick={() => adding = !adding}><Glyph name="plus" size={20} />Meal</button>
	<a class="find" href="/planner/calendar/search" aria-label="Search the calendar"><Glyph name="search" size={28} /></a>
</div>

{#if adding}
	<form class="card" method="POST" action="?/schedule" use:enhance={() => async ({result, update}) => {
		await update({ reset: false });
		if (result.type === 'success') { adding = false; recipeId = ''; }
	}}>
		<input type="hidden" name="token" value={data.token} />
		<label class="field">Date<input type="date" name="date" value={page.selected} required /></label>
		<label class="field">Meal<select name="recipeId" bind:value={recipeId}>
			<option value="">Type a name</option>
			{#each data.recipes as r (r.id)}<option value={String(r.id)}>{r.title}</option>{/each}
		</select></label>
		{#if !recipeId}<label class="field">Meal name<input name="title" required maxlength="80" placeholder="e.g. Leftovers" /></label>{/if}
		<button>Add meal</button>
		<button type="button" class="plain" onclick={() => adding = false}>Cancel</button>
	</form>
{/if}
{#if form?.error}<p role="alert" class="error">{form.error}</p>{/if}
{#if form?.planned && !adding}
	<p role="status">Meal added. <a href={to(data.view, form.planned)}>View day</a></p>
{/if}

<nav class="word-switch" aria-label="Calendar view">
	<a href={sideHref('week')} class:on={data.view === 'week'} aria-current={data.view === 'week' ? 'page' : undefined} data-sveltekit-replacestate>Week</a>
	<a href={sideHref('month')} class:on={data.view === 'month'} aria-current={data.view === 'month' ? 'page' : undefined} data-sveltekit-replacestate>Month</a>
</nav>

{#if !page.connected}
	<p class="muted">No external calendar yet. Calendars added to the wall in Tesserae show up here too.</p>
{/if}

<div class="step">
	<a class="arrow" href={step(page.prev)} aria-label={`Previous ${data.view}`} data-sveltekit-replacestate data-sveltekit-noscroll><Glyph name="back" size={22} /></a>
	<span class="range" aria-live="polite">{page.label}</span>
	{#if !page.current}<a class="now" href={todayHref} data-sveltekit-replacestate data-sveltekit-noscroll>Today</a>{/if}
	<a class="arrow next" href={step(page.next)} aria-label={`Next ${data.view}`} data-sveltekit-replacestate data-sveltekit-noscroll><Glyph name="back" size={22} /></a>
</div>

{#if data.view === 'week'}
	<ol class="card week">
		{#each data.week.days as d (d.date)}
			<li
				id={`d-${d.date}`}
				aria-label={d.label}
				class:today={d.today}
				class:past={d.past && data.week.current}
				class:picked={d.date === data.week.selected && !d.today && !data.stepped}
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
				aria-label={`${c.label}, ${c.events.length} event${c.events.length === 1 ? '' : 's'}${c.meals.length ? ', ' + c.meals.map((m) => m.title).join(', ') : ''}`}
				data-sveltekit-replacestate
				data-sveltekit-noscroll
			>
				<b>{c.day}</b>
				<span class="dots">{#if c.meals.length}<i class="food"></i>{/if}{#each dots(c.events.length) as _, j (j)}<i></i>{/each}</span>
				<span class="titles" aria-hidden="true">
					{#if c.meals.length}<span class="food">{c.meals.map((m) => m.title).join(' · ')}</span>{/if}
					{#each c.events.slice(0, SHOWN) as e (e.key)}<span class:past={e.past}>{e.title}</span>{/each}
					{#if c.events.length > SHOWN}<span class="plus">+{c.events.length - SHOWN}</span>{/if}
				</span>
			</a>
		{/each}
	</div>
	<section class="card chosen" aria-label={data.month.day.label}>
		<div class="one"><CalendarDay day={data.month.day} /></div>
		<a class="more" href={to('week', data.month.selected)}>Open this week</a>
	</section>
{/if}

{#if page.error}<p class="muted">Some calendars did not load: {page.error}</p>{/if}

<style>
	.add { margin-left: auto; }
	.dots .food { background: var(--sun); }
	.titles .food { color: var(--sun-ink); }
	@media (max-width: 360px) { h1 { font-size: 1.65rem; } }
	.find {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin-right: -8px;
		color: var(--accent-ink);
	}
	/* Week · Month: the shared .word-switch, closer to the step row. */
	.word-switch {
		margin-bottom: 6px;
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
		font-size: var(--text-md);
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
	/* Today is the only accent in the week. */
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
		font-size: var(--text-xs);
		font-weight: 700;
		color: var(--muted);
	}
	.cell {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		min-height: 52px;
		padding: 4px 0;
		border-radius: var(--radius-sm);
		background: var(--card);
		color: var(--ink);
		text-decoration: none;
	}
	.cell.out {
		opacity: 0.4;
	}
	.cell b {
		font-size: var(--text-sm);
		font-weight: 600;
		line-height: 1.3;
		font-variant-numeric: tabular-nums;
	}
	/* Today: the number in an accent pill. The chosen day: a warm tint, as in the week. */
	.cell.today b {
		min-width: 1.6em;
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--on-accent);
		text-align: center;
	}
	.cell.on {
		background: var(--sun-soft);
	}
	.dots {
		display: flex;
		gap: 2px;
		min-height: 5px;
	}
	.dots i {
		width: 5px;
		height: 5px;
		border-radius: var(--radius-round);
		background: var(--ink);
	}
	.titles {
		display: none;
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
	/* Tablet: the week in two columns of day cards; month cells are tall and name their events. */
	@media (min-width: 641px) {
		.week {
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 14px;
			padding: 0;
			background: none;
			box-shadow: none;
			border: 0;
		}
		.week li,
		.week li + li,
		.week li.picked {
			margin: 0;
			padding: 14px 16px;
			border: 0;
			border-radius: var(--radius-lg);
			background: var(--card);
			box-shadow: var(--shadow);
		}
		.week li.picked {
			background: var(--sun-soft);
		}
		.grid {
			gap: 6px;
		}
		.cell {
			align-items: stretch;
			min-height: 112px;
			padding: 6px 8px;
		}
		.cell b {
			align-self: flex-start;
		}
		.dots {
			display: none;
		}
		.titles {
			display: flex;
			flex-direction: column;
			gap: 2px;
			min-width: 0;
			font-size: var(--text-xs);
			line-height: 1.3;
		}
		.titles span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.titles .past {
			opacity: 0.55;
		}
		.titles .plus {
			color: var(--muted);
			font-weight: 600;
		}
		.chosen {
			padding: 16px;
		}
	}
</style>
