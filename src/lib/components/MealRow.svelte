<script lang="ts">
	import type { Meal } from '$lib/server/domain/recipes';
	import Glyph from './Glyph.svelte';
	let { meal }: { meal: Meal } = $props();
</script>

{#if meal.recipeId}
	<a href={`/planner/recipes/${meal.recipeId}?serves=${meal.servings}`}>
		<Glyph name="cooking" size={22} />
		<span>{meal.title}</span>
		<span class="next"><Glyph name="back" size={16} /></span>
	</a>
{:else}
	<div><Glyph name="cooking" size={22} /><span>{meal.title}</span></div>
{/if}

<style>
	div, a {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 10px;
		padding: 6px 12px;
		box-sizing: border-box;
		min-height: 44px;
		background: var(--sun-soft);
		color: var(--sun-ink);
		font-weight: 600;
		text-decoration: none;
		overflow-wrap: anywhere;
		border-radius: var(--radius-md);
	}
	.next { margin-left: auto; display: flex; transform: rotate(180deg); }
</style>
