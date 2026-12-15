<script lang="ts">
	import { enhance } from '$app/forms';
	import { keep } from '$lib/enhance';
	import MealRow from './MealRow.svelte';
	import Glyph from './Glyph.svelte';
	import type { PageDay } from '$lib/server/domain/calendar-page';
	// One date on the Calendar tab (ADR-45): what is on.
	let { day }: { day: PageDay } = $props();
</script>

<div class="dlabel">
	<span class="wd">{day.weekday}</span>
	<b>{day.day}</b>
</div>
<div class="what">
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
	{:else if !day.meals.length}
		<span class="muted free">Nothing on</span>
	{/if}
	{#each day.meals as meal (meal.id)}
		<div class="meal">
			<MealRow {meal} />
			<details>
				<summary aria-label={`Options for ${meal.title}`}><Glyph name="more" /></summary>
				<form method="POST" action="?/removeMeal" use:enhance={keep()}>
					<input type="hidden" name="id" value={meal.id} />
					<button class="ghost">Remove meal</button>
				</form>
			</details>
		</div>
	{/each}
</div>

<style>
	.meal { display: flex; align-items: center; flex-wrap: wrap; }
	.meal:has(details[open]) details { width: 100%; text-align: right; }
	summary { display: grid; place-items: center; width: 44px; height: 44px; margin-left: auto; cursor: pointer; }
	summary::-webkit-details-marker { display: none; }

	.dlabel {
		flex: none;
		width: 38px;
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1.15;
	}
	.wd {
		font-size: var(--text-xs);
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--muted);
	}
	b {
		font-family: var(--serif);
		font-variation-settings: 'SOFT' 100, 'WONK' 1;
		font-weight: 650;
		font-size: var(--text-lg);
	}
	.what {
		flex: 1;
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
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.title {
		font-size: var(--text-md);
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
		font-size: var(--text-sm);
	}
</style>
