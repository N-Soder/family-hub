<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
</script>

<main>
	<h1>Pair this screen</h1>
	<p>On a phone, open <strong>Planner → Settings → Board</strong> and tap <strong>Pair a screen</strong>. Type the code here.</p>
	<form method="POST" use:enhance class="card">
		<label>Code <input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]*" maxlength="7" required /></label>
		<label>Name this screen <input name="name" placeholder="Kitchen TV" maxlength="40" /></label>
		{#if form?.error}<p class="error" role="alert">{form.error}</p>{/if}
		<button>Pair</button>
	</form>
{#if data.adult}
		<p class="muted">You are signed in as an adult, so the Board opens without pairing on this device.</p>
		<a class="open" href="/board">Open the Board →</a>
	{/if}
</main>

<style>
	main {
		max-width: 28rem;
		margin: 8vh auto;
		padding: 0 16px;
	}
	form {
		display: grid;
		gap: 14px;
		margin-top: 1rem;
	}
	label {
		display: grid;
		gap: 6px;
		font-weight: 600;
	}
	input {
		font: var(--text-md) var(--sans);
		padding: 11px 14px;
		border: 1.5px solid var(--line-strong);
		border-radius: var(--radius-md);
		background: var(--card);
		color: var(--ink);
	}
	input[name='code'] {
		font-size: var(--text-xl);
		letter-spacing: 0.3em;
		text-align: center;
	}
	button {
		min-height: 48px;
		font-size: var(--text-md);
	}
	.open {
		display: flex;
		align-items: center;
		min-height: 44px;
	}
	.error {
		margin: 0;
	}
</style>
