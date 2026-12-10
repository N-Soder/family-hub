<script lang="ts">
	import BackLink from '$lib/components/BackLink.svelte';
	import { enhance } from '$app/forms';
	import { keep } from '$lib/enhance';
	import MemberFields from '$lib/components/MemberFields.svelte';
	import TemplateFields from '$lib/components/TemplateFields.svelte';
	import WeekPattern from '$lib/components/WeekPattern.svelte';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<BackLink href="/planner/members" label="Members" />
<h1>{data.member.name}</h1>
{#if form?.saved}<p role="status" class="muted">{form.saved}</p>{/if}

<div class="cols-2">
<form method="POST" action="?/save" use:enhance={keep()} class="card">
	<MemberFields m={data.member} errors={form?.errors ?? {}} />
	<button>Save</button>
</form>
<div>

{#if data.member.kind === 'baby'}
<h2 class="first">Day plans</h2>
<div class="card">
	{#each data.templates as t (t.id)}
		<a class="tpl" href={`/planner/routines/${t.id}`}>
			<strong>{t.name}</strong>
			<span class="muted">{t.active ? 'in use' : 'not in use'}</span>
		</a>
	{:else}
		<p class="muted">No plan yet. Add one, then its steps: a time each (“at 7:00”) or a gap after an earlier step (“3 h after Woke up”).</p>
	{/each}
</div>
<p class="muted hint">The first plan in use shows on the wall behind the {data.member.name} button and on the Routines tab, where you tick it.</p>
<details class="card disclose" open={Boolean(form?.templateErrors) || data.templates.length === 0}>
	<summary>Add plan</summary>
	<form method="POST" action="?/addPlan">
		<label class="field">Name <input name="name" placeholder="6–9 months" required maxlength="60" /></label>
		{#if form?.templateErrors?.name}<p class="error">{form.templateErrors.name}</p>{/if}
		<input type="hidden" name="active" value="on" />
		<button>Add plan</button>
	</form>
</details>
{:else}
<h2 class="first">Week</h2>
<div class="card">
	<WeekPattern memberId={data.member.id} dayTypes={data.dayTypes} pattern={data.pattern} todayWeekday={data.todayWeekday} />
	<p class="muted hint">Day types decide which steps show.</p>
	<a class="rowlink" href="/planner/schedule">See the whole schedule →</a>
</div>

<h2>Routines</h2>
<div class="card">
	{#each data.templates as t (t.id)}
		<a class="tpl" href={`/planner/routines/${t.id}`}>
			<strong>{t.name}</strong>
			<span class="muted">{t.windowStart}–{t.windowEnd}{t.active ? '' : ' · inactive'}</span>
		</a>
	{:else}
		<p class="muted">No routines yet.</p>
	{/each}
</div>
<details class="card disclose" open={Boolean(form?.templateErrors)}>
	<summary>Add routine</summary>
	<form method="POST" action="?/addTemplate" class="tplform">
		<TemplateFields errors={form?.templateErrors ?? {}} />
		<button>Add routine</button>
	</form>
</details>
{/if}
</div>
</div>

<style>
	.first {
		margin-top: 0;
	}
	.hint {
		margin: 10px 0 0;
		font-size: var(--text-sm);
	}
	.tpl {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		min-height: 44px;
		padding: 6px 0;
		border-top: 1px solid var(--line);
		color: inherit;
		text-decoration: none;
	}
	.tpl:first-child {
		border-top: none;
	}
	.rowlink {
		display: flex;
		align-items: center;
		min-height: 44px;
	}
	button {
		min-height: 44px;
	}
	/* Day checkboxes and the active switch in the shared routine fields: 44 px targets. */
	.tplform :global(fieldset.days) {
		gap: 0 6px;
	}
	.tplform :global(fieldset.days label) {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		min-width: 44px;
		padding-right: 10px;
	}
	.tplform :global(label.field:has(input[type='checkbox'])) {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
	}
</style>
