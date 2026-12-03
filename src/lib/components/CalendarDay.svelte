<script lang="ts">
	import Glyph from './Glyph.svelte';
	import type { PageDay } from '$lib/server/domain/calendar-page';
	// One date on the Calendar tab (ADR-45): who is where, then what is on.
	let { day }: { day: PageDay } = $props();
</script>

<div class="dlabel">
	<span class="wd">{day.weekday}</span>
	<b>{day.day}</b>
</div>
<div class="what">
	{#if day.cover.length}
		<ul class="cover" aria-label="Who is where">
			{#each day.cover as c (c.memberId)}
				<li class="pill tone-{c.tone}">{c.name} · {c.dayType}</li>
			{/each}
		</ul>
	{/if}
	{#if day.events.length}
		<ul class="events">
			{#each day.events as e (e.key)}
				<li class:past={e.past}>
					<span class="time">{e.time ?? 'All day'}</span>
					<span class="title">
						{#if e.who}<span class="who tone-{e.who.tone}"><Glyph name={e.who.icon} size={17} label={e.who.name} /></span>{/if}{e.title}{#if e.location}<span class="muted">{` · ${e.location}`}</span>{/if}
					</span>
				</li>
			{/each}
		</ul>
	{:else}
		<span class="muted free">Nothing on</span>
	{/if}
</div>

<style>
	.dlabel {
		flex: none;
		width: 38px;
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1.15;
	}
	.wd {
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	b {
		font-family: var(--serif);
		font-variation-settings: 'SOFT' 100, 'WONK' 1;
		font-weight: 650;
		font-size: 1.35rem;
	}
	.what {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding-top: 2px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.cover {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
	}
	.cover li {
		padding: 1px 8px;
		border-radius: 8px;
		font-size: 0.78rem;
	}
	.events {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.events li {
		display: grid;
		grid-template-columns: 4.4rem minmax(0, 1fr);
		gap: 6px;
		align-items: baseline;
	}
	.time {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--accent-ink);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.title {
		overflow-wrap: anywhere;
	}
	.past {
		opacity: 0.55;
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
	.free {
		font-size: 0.9rem;
	}
</style>
