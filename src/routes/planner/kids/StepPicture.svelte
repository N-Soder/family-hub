<script lang="ts">
	import Glyph from '$lib/components/Glyph.svelte';
	let { name }: { name: string | null } = $props();
</script>

<!-- Small storybook details on the same 256-unit grid as the shared Phosphor art. -->
<span class="picture">
	{#if name === 'tooth'}
		<svg viewBox="0 0 256 256" aria-hidden="true" fill="currentColor">
			<path d="M128 42C58 12 26 60 46 146S91 248 100 193Q109 151 128 151T156 193C165 248 190 232 210 146S198 12 128 42Z" fill="var(--tone)" fill-opacity=".48" stroke="currentColor" stroke-width="15" />
			<circle cx="94" cy="92" r="9" />
			<circle cx="162" cy="92" r="9" />
			<path d="M109 111q19 22 38 0" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" />
			<path d="M208 3Q212 39 248 43Q212 47 208 83Q204 47 168 43Q204 39 208 3Z" stroke="var(--tone-soft)" stroke-width="7" />
		</svg>
	{:else}
		<Glyph {name} />
	{/if}
	{#if name === 'bath' || name === 'book' || name === 'shirt'}
		<svg viewBox="0 0 256 256" aria-hidden="true" fill="currentColor">
			{#if name === 'bath'}
				<g stroke="currentColor" stroke-width="9" fill="var(--card)">
					<circle cx="131" cy="77" r="13" />
					<circle cx="172" cy="51" r="19" />
					<circle cx="208" cy="80" r="9" />
				</g>
			{:else if name === 'book'}
				<path d="M54 102h42m-42 25h34m-34 25h42" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" />
				<path d="m179 94 10 20 22 3-16 16 4 22-20-10-20 10 4-22-16-16 22-3Z" />
			{:else}
				<path d="M128 161C66 119 111 95 128 117C145 95 190 119 128 161Z" fill="var(--tone)" />
			{/if}
		</svg>
	{/if}
</span>

<style>
	.picture {
		display: grid;
		height: 100%;
		width: 100%;
	}
	.picture :global(svg) {
		grid-area: 1 / 1;
		width: 100%;
		height: 100%;
		min-height: 0;
	}
</style>
