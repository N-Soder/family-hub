<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Glyph from '$lib/components/Glyph.svelte';
	import { libraryRows, recentPaths } from '$lib/library';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let query = $state('');
	let paths = $state<string[]>([]);
	const searching = $derived(Boolean(query.trim()));
	const rows = $derived(libraryRows(data.items, query, paths));
	const collections = $derived([
		{ title: 'Notes', icon: 'note', href: '/planner/notes', count: `${data.notes} shared note${data.notes === 1 ? '' : 's'}` },
		{ title: 'Recipes', icon: 'cooking', href: '/planner/recipes', count: `${data.recipes} family recipe${data.recipes === 1 ? '' : 's'}` },
		{ title: 'Gifts', icon: 'gift', href: '/planner/gifts', count: `${data.people} ${data.people === 1 ? 'person' : 'people'} · ${data.ideas} idea${data.ideas === 1 ? '' : 's'}` }
	]);

	onMount(() => {
		paths = recentPaths();
		const es = new EventSource('/api/events');
		es.addEventListener('change', () => invalidateAll());
		return () => es.close();
	});
</script>

<div class="narrow">
	<h1>Library</h1>
	<label class="search">
		<Glyph name="search" size={22} />
		<input type="search" bind:value={query} aria-label="Search library" placeholder="Search library" />
	</label>
	{#if !searching}
		<nav class="card" aria-label="Collections">
			{#each collections as c (c.href)}
				<a href={c.href} class="collection">
					{@render entry(c.icon, c.title, c.count, 30)}
				</a>
			{/each}
		</nav>
	{/if}
	{#if searching || rows.length}
		<h2>{searching ? 'Results' : 'Recently opened'}</h2>
		{#if rows.length}
			<div class="card">
				{#each rows as row (row.href)}
					<a href={row.href}>{@render entry(row.kind, row.title, row.subtitle, 22)}</a>
				{/each}
			</div>
		{:else}
			<p class="muted" role="status">No matches. Try a note title, first line, recipe, ingredient, person or gift.</p>
		{/if}
	{/if}
</div>

{#snippet entry(icon: string, title: string, subtitle: string, size: number)}
	<span class="badge tone-{icon === 'note' ? 4 : icon === 'cooking' ? 1 : 3}"><Glyph name={icon} {size} /></span>
	<span class="text"><strong>{title}</strong><span class="muted">{subtitle}</span></span>
	<span class="arrow"><Glyph name="back" size={18} /></span>
{/snippet}

<style>
	.search, a {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.search {
		background: var(--card);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		color: var(--muted);
		padding: 0 14px;
		margin-bottom: 20px;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 48px;
		background: transparent;
		border: none;
		color: var(--ink);
		font: inherit;
		font-size: var(--text-md);
	}
	.card { padding-block: 6px; }
	a {
		min-height: 68px;
		color: inherit;
		text-decoration: none;
	}
	a + a { border-top: 1px solid var(--line); }
	.collection { min-height: 82px; gap: 14px; }
	.badge {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: var(--radius-round);
		color: var(--tone-ink);
		background: var(--tone-soft);
	}
	.collection .badge { width: 50px; height: 50px; border-radius: var(--radius-md); }
	.text { flex: 1; min-width: 0; padding: 8px 0; overflow-wrap: anywhere; }
	strong { font-weight: 600; }
	.collection strong { font-size: var(--text-md); }
	.muted { display: block; font-size: var(--text-sm); }
	.arrow { display: flex; transform: rotate(180deg); color: var(--muted); }
</style>
