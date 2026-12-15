<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { keep } from '$lib/enhance';
	import { lines, maxServings, scaleIngredient } from '$lib/recipes';
	import BackLink from '$lib/components/BackLink.svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.recipe);
	let sending = $state(false);
	let loading = $state(false);
	let draft = $state<NonNullable<PageProps['form']>['draft']>();
	let count = $state<number>();
	let have = $state<number[]>([]);
	// Indexes are only meaningful for this particular version of a recipe.
	afterNavigate(() => {
		have = [];
		count = undefined;
		draft = undefined;
	});
	const servings = $derived(count ?? data.servings);
	const ingredients = $derived(r ? r.ingredients.map((line) => scaleIngredient(line, r.servings, servings)) : []);
	const missing = $derived(ingredients.length - have.length);
</script>

<div class="narrow">
	{#if data.editing}
		<BackLink href={r ? `/planner/recipes/${r.id}` : '/planner/recipes'} label={r ? 'Recipe' : 'Recipes'} />
		<h1>{r ? 'Edit recipe' : 'New recipe'}</h1>
		{#if !r}
			<form class="card" method="POST" action="?/importRecipe" use:enhance={() => {
				loading = true;
				return async ({update}) => {
					await update({ reset: false, invalidateAll: false });
					loading = false;
					if (form?.draft) draft = form.draft;
				};
			}}>
				<label class="field">Import from a website<input type="url" required name="url" placeholder="Paste a recipe link" maxlength="2000" /></label>
				<button class="ghost" disabled={loading}>{loading ? 'Reading recipe…' : 'Import recipe'}</button>
				{#if form?.importError}<p role="alert" class="error">{form.importError}</p>
				{:else if draft}<p role="status">Review the ingredients, servings and steps before saving.</p>{/if}
			</form>
		{/if}
		<form class="card" method="POST" action="?/save" use:enhance={keep()}>
			{#if r}<input type="hidden" name="version" value={r.version} />{/if}
			<label class="field">Recipe name<input required name="title" maxlength="80" value={r?.title ?? draft?.title ?? ''} /></label>
			<div class="pair">
				<label class="field">Serves<input required type="number" name="servings" placeholder="Servings" min="1" max={maxServings} value={r?.servings ?? (draft ? draft.servings ?? '' : 4)} /></label>
				<label class="field">Minutes<input type="number" name="minutes" min="1" max="10080" value={r?.minutes ?? draft?.minutes ?? ''} /></label>
			</div>
			<label class="field">Ingredients
				<textarea required name="ingredients" rows="6" maxlength="16000" placeholder={'500 g pasta\n2 lemons\n½ cup parmesan'} value={r?.ingredients.map((i) => i.raw).join('\n') ?? draft?.ingredients ?? ''}></textarea>
				<small>One per line. Put the amount first to scale it.</small>
			</label>
			<label class="field">Method
				<textarea required name="method" rows="5" maxlength="16000" placeholder="One step per line" value={r?.method ?? draft?.method ?? ''}></textarea>
			</label>
			<label class="field">Family notes<textarea name="notes" rows="2" maxlength="4000" value={r?.notes ?? ''}></textarea></label>
			<label class="field">Source link<input type="url" name="source" placeholder="https://" maxlength="2000" value={r?.source ?? draft?.source ?? ''} /></label>
			<label class="check"><input type="checkbox" name="favourite" checked={r?.favourite} />Favourite</label>
			{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
			<button disabled={loading}>Save recipe</button>
		</form>
		{#if r}
			<details class="card">
				<summary>Delete recipe</summary>
				<p>Planned meals keep their names. Shopping items stay on the list.</p>
				<form method="POST" action="?/remove" use:enhance={keep()}>
					<input type="hidden" name="version" value={r.version} /><button>Confirm delete</button>
				</form>
			</details>
		{/if}
	{:else if r}
		<div class="spread">
			<BackLink href="/planner/recipes" label="Recipes" />
			<a class="plain" href={`/planner/recipes/${r.id}?edit`}><Glyph name="pencil" size={20} />Edit</a>
		</div>
		<h1>{r.title}</h1>
		<div class="meta">
			{#if r.minutes}<Glyph name="clock" size={20} /> <span>{r.minutes} min</span><span>·</span>{/if}<span>Serves {servings}</span>
			{#if r.favourite}<Glyph name="heart" label="Favourite" size={20} />{/if}
		</div>
		<details class="card plan">
			<summary><Glyph name="calendar" />Add to calendar</summary>
			<form method="POST" action="?/schedule" use:enhance={keep()}>
				<input type="hidden" name="recipeId" value={r.id} />
				<input type="hidden" name="servings" value={servings} />
				<input type="hidden" name="token" value={data.token} />
				<label class="field">Date<input required type="date" name="date" value={data.today} /></label>
				<button>Add meal for {servings}</button>
			</form>
		</details>
		{#if form?.planned}
			<p role="status">Meal added. <a href={`/planner/calendar?date=${form.planned}`}>View in Calendar</a></p>
		{/if}
		<section class="card">
			<h2>Ingredients</h2>
			<div class="scale">
				<strong>Servings</strong>
				<button class="plain" aria-label="Fewer servings" disabled={servings <= 1} onclick={() => count = servings - 1}>−</button>
				<b aria-live="polite">{servings}</b>
				<button class="plain" aria-label="More servings" disabled={servings >= maxServings} onclick={() => count = servings + 1}>+</button>
			</div>
			{#if servings !== r.servings}
				<div class="spread"><small>Check ranges and amounts in the steps.</small><button class="plain" onclick={() => count = r.servings}>Reset</button></div>
			{/if}
			<p class="muted">Tick what you have. Only missing items go to the list.</p>
			<form method="POST" action="?/send" use:enhance={() => {
				sending = true;
				return async ({ update }) => {
					await update({ reset: false });
					sending = false;
				};
			}}>
				<input type="hidden" name="version" value={r.version} />
				<input type="hidden" name="servings" value={servings} />
				<input type="hidden" name="token" value={data.token} />
				{#each ingredients as item, i (i)}
					<label class="check"><input type="checkbox" name="have" disabled={sending} value={i} bind:group={have} /><span>{item}</span></label>
				{/each}
				{#if data.lists.length}
					{#if data.lists.length > 1}
						<label class="field">Shopping list<select name="listId">{#each data.lists as l (l.id)}<option value={l.id}>{l.name}</option>{/each}</select></label>
					{:else}
						<input type="hidden" name="listId" value={data.lists[0].id} />
					{/if}
					<button class="send" disabled={!missing || sending}><Glyph name="cart" size={22} />{missing ? `Send ${missing} to ${data.lists.length === 1 ? data.lists[0].name : 'list'}` : 'You have everything'}</button>
				{:else}
					<p><a href="/planner/lists">Create a shopping list</a> to send missing items.</p>
				{/if}
				{#if form?.sent}
					{@const c = form.sent.counts}
					<p role="status">{c.added} added · {c.unticked} reopened · {c.exists} already listed. <a href={`/planner/lists?list=${form.sent.id}`}>Open {form.sent.name}</a></p>
				{/if}
			</form>
		</section>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<section class="card">
			<h2>Method</h2>
			<ol>{#each lines(r.method) as step, i (i)}<li>{step}</li>{/each}</ol>
			{#if r.notes}<h2>Notes</h2><p class="notes">{r.notes}</p>{/if}
			{#if r.source}<a href={r.source} target="_blank" rel="noreferrer">Original recipe ↗</a>{/if}
		</section>
	{/if}
</div>

<style>
	.narrow { overflow-wrap: anywhere; }
	h1 { margin-bottom: 6px; }
	h2 { margin: 0 0 10px; }
	.meta, .scale, .check, .send, .plan summary { display: flex; gap: 10px; align-items: center; }
	.meta { color: var(--muted); gap: 6px; margin-bottom: 16px; }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
	.pair label, input { min-width: 0; }
	.check { min-height: 48px; cursor: pointer; }
	.check + .check { border-top: 1px solid var(--line); }
	.check input { accent-color: var(--teal); flex: none; width: 23px; height: 23px; margin: 0; }
	.check input:checked + span { text-decoration: line-through; color: var(--muted); }
	.scale { background: var(--teal-soft); border-radius: var(--radius-md); padding-left: 12px; color: var(--teal-ink); }
	.scale strong { flex: 1; }
	.scale button { font-size: var(--text-lg); color: inherit; }
	.scale b { text-align: center; min-width: 22px; }
	.muted, small { font-weight: 400; font-size: var(--text-sm); color: var(--muted); margin: 10px 0 2px; }
	.plan { padding-block: 6px; background: var(--sun-soft); color: var(--sun-ink); }
	.plan summary { min-height: 44px; font-weight: 600; cursor: pointer; }
	.plan form { padding-bottom: 10px; }
	.field { margin-top: 10px; }
	.send { width: 100%; justify-content: center; margin-top: 12px; }
	button:disabled { opacity: 0.55; cursor: default; }
	ol { padding-left: 22px; margin-bottom: 0; }
	li { padding: 0 0 14px 6px; }
	li::marker { font-weight: 700; color: var(--teal-ink); }
	.notes { white-space: pre-wrap; }
</style>
