<script lang="ts">
	import GlyphPicker from './GlyphPicker.svelte';
	type M = { name: string; shortLabel: string; kind: string; icon: string; displayMode: string; active: boolean };
	let { m = null, errors = {} }: { m?: M | null; errors?: Record<string, string> } = $props();
</script>

<label class="field">Name <input name="name" value={m?.name ?? ''} required maxlength="60" /></label>
{#if errors.name}<p class="error">{errors.name}</p>{/if}
<label class="field">Short label (2–3 letters, shown on the wall) <input name="shortLabel" value={m?.shortLabel ?? ''} required maxlength="3" /></label>
{#if errors.shortLabel}<p class="error">{errors.shortLabel}</p>{/if}
<div class="row kinds">
	<label class="field">Kind
		<select name="kind">
			<option value="child" selected={m?.kind !== 'adult' && m?.kind !== 'baby'}>Child</option>
			<option value="baby" selected={m?.kind === 'baby'}>Baby (day plan, ticked on phones)</option>
			<option value="adult" selected={m?.kind === 'adult'}>Adult</option>
		</select>
	</label>
	<label class="field">Wall display
		<select name="displayMode">
			<option value="picture" selected={m?.displayMode === 'picture'}>Picture (pre-reader, 6 big steps)</option>
			<option value="reader" selected={m?.displayMode !== 'picture'}>Reader (text, 8 steps)</option>
		</select>
	</label>
</div>
<div class="field">Glyph <GlyphPicker name="icon" value={m?.icon} /></div>
<label class="active-row">
	<span>Active</span>
	<input type="checkbox" role="switch" name="active" checked={m?.active ?? true} />
</label>

<style>
	.kinds > label {
		flex: 1 1 200px;
		min-width: 0;
	}
	.active-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 44px;
		margin: 0 0 14px;
		font-weight: 600;
	}
	/* A plain checkbox drawn as a switch (same look as Settings). */
	input[role='switch'] {
		appearance: none;
		flex: none;
		width: 52px;
		height: 32px;
		margin: 0;
		border-radius: var(--radius-pill);
		background: var(--line-strong);
		position: relative;
		cursor: pointer;
		transition: background 0.15s;
	}
	input[role='switch']::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 26px;
		height: 26px;
		border-radius: var(--radius-round);
		background: var(--card);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
		transition: transform 0.15s;
	}
	input[role='switch']:checked {
		background: var(--accent);
	}
	input[role='switch']:checked::after {
		transform: translateX(20px);
	}
	input[role='switch']:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
