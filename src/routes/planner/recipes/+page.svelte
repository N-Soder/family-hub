<script lang="ts">
	import { ingredientName, matchesIngredients } from '$lib/recipes';
	import Glyph from '$lib/components/Glyph.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	let query = $state('');
	let filter = $state('');
	let selected = $state<string[]>([]);
	const names = $derived(Array.from(new Set(data.recipes.flatMap((r) => r.ingredients.map((i) => ingredientName(i.name.toLowerCase()))))).sort());
	const terms = $derived([...selected, filter.trim()].filter(Boolean));
	const recipes = $derived(data.recipes.filter((r) => matchesIngredients(r.ingredients, terms) &&
		query.trim().toLowerCase().split(/\s+/).every((word) => [r.title, ...r.ingredients.map((i) => i.raw)].join(' ').toLowerCase().includes(word))));
	function add(name: string) {
		const term = ingredientName(name.trim().toLowerCase());
		if (term && !selected.includes(term)) selected = [...selected, term];
		filter = '';
	}
</script>

<div class="narrow">
	<div class="spread">
		<h1>Recipes</h1>
		<a class="plain" href="/planner/recipes/new"><Glyph name="plus" />New recipe</a>
	</div>
	{#if data.recipes.length}
		<label class="field"><input type="search" aria-label="Search recipes" placeholder="Search by name or ingredient" bind:value={query} /></label>
		<details class="filter">
			<summary>I have…{terms.length ? ' (' + terms.length + ')' : ''}</summary>
			<p class="muted">Show recipes with all these ingredients.</p>
			<form onsubmit={(e) => { e.preventDefault(); add(filter); }}>
				<label class="field"><input aria-label="Ingredient" placeholder="e.g. lemon" bind:value={filter} /></label>
				<button class="plain" disabled={!filter.trim()}>Add</button>
			</form>
			{#each selected as name (name)}
				<button class="choice chosen" aria-label={`Remove ${name}`} onclick={() => selected = selected.filter((n) => n !== name)}>{name} ×</button>
			{/each}
			{#each names.filter((n) => !selected.includes(n) && n.includes(ingredientName(filter.trim().toLowerCase()))).slice(0, 6) as name (name)}
				<button class="choice" onclick={() => add(name)}>{name}</button>
			{/each}
		</details>
		{#if terms.length}
			<div class="spread"><strong>{recipes.length} matching</strong><button class="plain" onclick={() => { selected = []; filter = ''; }}>Clear filters</button></div>
		{/if}
		{#if recipes.length}
			<div class="card">
				{#each recipes as r (r.id)}
					<a href={`/planner/recipes/${r.id}`}>
						<span class="pot"><Glyph name="cooking" size={26} /></span>
						<span class="text"><strong>{r.title}</strong>
							<span class="muted">{r.minutes ? `${r.minutes} min · ` : ''}Serves {r.servings}</span>
						</span>
						{#if r.favourite}<span class="heart"><Glyph name="heart" label="Favourite" /></span>{/if}
					</a>
				{/each}
			</div>
		{:else}<p class="muted">No matching recipes.</p>{/if}
	{:else}
		<p class="card">Save a family recipe to plan meals and send missing ingredients to your shopping list.</p>
	{/if}
</div>

<style>
	.filter { margin-bottom: 12px; }
	summary { cursor: pointer; color: var(--accent-ink); font-weight: 600; line-height: 44px; }
	form { display: flex; gap: 10px; align-items: center; }
	form label { flex: 1; min-width: 0; }
	.choice { margin: 2px; max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
	.choice.chosen { background: var(--teal-ink); color: white; }
	.card { padding-block: 6px; }
	.card a { display: flex; align-items: center; gap: 12px; min-height: 74px; color: inherit; text-decoration: none; }
	.card a + a { border-top: 1px solid var(--line); }
	.pot { display: grid; place-items: center; width: 44px; height: 44px; background: var(--teal-soft); color: var(--teal-ink); border-radius: var(--radius-md); }
	.text { flex: 1; overflow-wrap: anywhere; padding: 8px 0; }
	.muted { display: block; font-size: var(--text-sm); }
	.heart { color: var(--accent-ink); }
</style>
