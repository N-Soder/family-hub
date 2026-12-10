<script lang="ts">
	import { onMount } from 'svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const s = $derived(data.search);
	const short = $derived(s.q.length < 2);
	const none = $derived(!s.upcoming.length && !s.past.length);

	let box: HTMLInputElement | undefined = $state();
	onMount(() => {
		if (!s.q) box?.focus();
	});
</script>

<div class="reading">
<h1>Search</h1>

<form method="GET" role="search" data-sveltekit-replacestate data-sveltekit-keepfocus>
	<input bind:this={box} type="search" name="q" value={s.q} aria-label="Search events" placeholder="Dentist, swimming, a place…" minlength="2" maxlength="100" enterkeyhint="search" autocomplete="off" />
	<button>Search</button>
</form>

{#snippet hits(list: typeof s.upcoming)}
	<ul class="card hits">
		{#each list as h (h.key)}
			<li>
				<a href={`/planner/calendar?date=${h.date}#d-${h.date}`}>
					<span class="date">{h.label}</span>
					<span class="what">
						<span>{#if h.who}<span class="who tone-{h.who.tone}"><Glyph name={h.who.icon} size={17} label={h.who.name} /></span>{/if}{h.title}</span>
						<span class="muted sub">{h.time ?? 'All day'}{h.location ? ` · ${h.location}` : ''}</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

{#if !s.connected}
	<p class="muted">No calendar yet. Calendars added to the wall in Tesserae show up here too.</p>
{:else if short}
	<p class="muted">Type at least two letters. Searches event names, places and calendar names, past and coming.</p>
{:else if none}
	<p class="muted" role="status">Nothing found for “{s.q}”.</p>
{:else}
	{#if s.upcoming.length}
		<h2>Coming up</h2>
		{@render hits(s.upcoming)}
		{#if s.upcomingMore}<p class="muted">And {s.upcomingMore} more further out.</p>{/if}
	{/if}
	{#each s.past as g (g.heading)}
		<h2>{g.heading}</h2>
		{@render hits(g.hits)}
	{/each}
	{#if s.pastMore && data.nextLimit}
		<a class="older" href={`?q=${encodeURIComponent(s.q)}&n=${data.nextLimit}`} data-sveltekit-replacestate data-sveltekit-noscroll>Show older ({s.pastMore} more)</a>
	{:else if s.pastMore}
		<p class="muted">Refine your search to find {s.pastMore} older matches.</p>
	{/if}
{/if}
{#if s.connected && !short}<p class="muted small">Only what your calendars send: some send recent months only.</p>{/if}
{#if s.error}<p class="muted">Some calendars did not load: {s.error}</p>{/if}
</div>

<style>
	/* Left-aligned under the layout's back link, at reading width. */
	.reading {
		max-width: var(--read-max);
	}
	form {
		display: flex;
		gap: 8px;
		margin-bottom: 14px;
	}
	input {
		flex: 1;
		min-width: 0;
		font: inherit;
		font-size: var(--text-md);
		padding: 11px 14px;
		border-radius: var(--radius-md);
		border: 1.5px solid var(--line-strong);
		background: var(--card);
		color: var(--ink);
	}
	h2 {
		margin: 18px 0 8px;
		font-family: var(--sans);
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--muted);
	}
	.hits {
		list-style: none;
		margin: 0;
		padding: 2px 14px;
	}
	.hits li + li {
		border-top: 1px solid var(--line);
	}
	.hits a {
		display: grid;
		grid-template-columns: 5.6rem minmax(0, 1fr);
		gap: 10px;
		align-items: baseline;
		padding: 11px 0;
		color: var(--ink);
		text-decoration: none;
	}
	.date {
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--accent-ink);
	}
	.what {
		display: flex;
		flex-direction: column;
		overflow-wrap: anywhere;
	}
	.sub,
	.small {
		font-size: var(--text-sm);
	}
	.who {
		display: inline-grid;
		place-items: center;
		vertical-align: -3px;
		margin-right: 5px;
		color: var(--tone-ink);
		--glyph-bg: var(--tone);
		--glyph-bg-opacity: 0.45;
	}
	.older {
		display: flex;
		align-items: center;
		min-height: 44px;
		margin-top: 8px;
		font-weight: 600;
		text-decoration: none;
	}
</style>
