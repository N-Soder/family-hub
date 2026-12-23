<script lang="ts">
	import { deserialize } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { updated } from '$app/state';
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import StepPicture from './StepPicture.svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import { cue, releaseAudio, setSoundOn, soundOn, unlockAudio } from '$lib/kid-feedback';
	import { KIDS_KEY } from '$lib/prefs';
	import { kidColumns } from '$lib/kid-grid';
	import { STAR_COLOURS, starColourFor, starLabel, type StarColour } from '$lib/star-colour';
	import type { PageProps } from './$types';
	import { personTone, toneAt } from '$lib/tones';
	let { data }: PageProps = $props();

	// Kid view (ADR-27): big cards, whole card is the button. Forgiving touch: a press ticks once
	// the finger has rested briefly (no need to lift), a quick tap ticks on lift even if the finger
	// slid a little; a done card needs a hold to undo, so a stray tap never unticks. Once every
	// card is done the routine is finished: the cards no longer undo (ADR-47).

	const UNDO_HOLD_MS = 900;
	const TICK_PRESS_MS = 150; // a finger resting this long ticks without waiting for the lift
	const EXIT_HOLD_MS = 2000;
	const SLOP_PX = 40; // a lift this far outside the card still counts
	const LOCK_MS = 700; // ignore a second tap on the same card (double taps, bouncy fingers)

	// Which child and routine: each tablet remembers the child; the routine starts on the one now.
	const KID_KEY = 'fh-kids-member';
	let pickedKid = $state<number | null>(null);
	let pickedRoutine = $state<number | null>(null);
	const kid = $derived(data.kids.find((k) => k.id === pickedKid) ?? data.kids[0] ?? null);
	const routine = $derived(kid?.routines.find((r) => r.id === pickedRoutine) ?? kid?.routines.find((r) => r.id === kid.defaultRoutine) ?? null);

	function pickKid(id: number) {
		pickedKid = id;
		pickedRoutine = null;
		cue('hint', sound);
		try {
			localStorage.setItem(KID_KEY, String(id));
		} catch {
			/* not remembered */
		}
	}

	// Ticks show at once; the server answer (and the live feed) settles them.
	const pending = new SvelteMap<number, boolean>();
	const isDone = (s: { id: number; done: boolean }) => pending.get(s.id) ?? s.done;
	const doneCount = $derived(routine ? routine.steps.filter(isDone).length : 0);
	const allDone = $derived(Boolean(routine && routine.steps.length && doneCount === routine.steps.length));

	let sound = $state(true);
	let celebrate = $state(false);
	// Both "All done!" stars: one colour per routine per day (star-colour.ts). An effect, so it also
	// holds for a routine that was already finished when the page opened.
	const starStore = {
		getItem: (k: string) => localStorage.getItem(k),
		setItem: (k: string, v: string) => localStorage.setItem(k, v)
	};
	let starColour = $state<StarColour>('sun');
	// A grown-up can make this routine's star a rainbow from their phone (ADR-52). Only the big
	// star and the one by "All done!"; the progress row stays yellow.
	const rainbow = $derived(Boolean(routine?.rainbow));
	const christmas = $derived(Boolean(routine?.christmas));
	const starName = $derived(christmas ? 'Christmas' : rainbow ? 'Rainbow' : starLabel(starColour));
	// Halo and name shade for a rainbow: one calm colour from the set.
	const starVar = $derived(christmas ? 'var(--leaf)' : rainbow ? 'var(--periwinkle)' : `var(--${starColour})`);
	$effect(() => {
		if (kid && routine && allDone) starColour = starColourFor(starStore, kid.id, routine.id);
	});
	// The tablet keeps this page open for days, so a deploy would never reach it. Kit checks for a
	// new build every minute (svelte.config.js); reload into it, but not over a celebration.
	$effect(() => {
		if (updated.current && !celebrate) location.reload();
	});
	let celebratedAt = 0;
	// The same finger's click lands on the overlay as it opens; only later taps close it, once the
	// colour has pulled back into the star (ADR-48).
	const closeParty = () => Date.now() - celebratedAt > 1600 && (celebrate = false);
	// Where the colour floods from: the middle of the card that finished the routine, in % of the screen.
	let floodFrom = $state({ x: 50, y: 50 });
	let celebrateTimer: ReturnType<typeof setTimeout> | undefined;
	let hintFor = $state<number | null>(null);
	let hintTimer: ReturnType<typeof setTimeout> | undefined;
	let popped = $state<number | null>(null);
	const lockedUntil = new Map<number, number>();

	async function setDone(stepId: number, done: boolean) {
		if (!done && allDone) return;
		lockedUntil.set(stepId, Date.now() + LOCK_MS);
		pending.set(stepId, done);
		const steps = routine?.steps ?? [];
		const nowAllDone = done && steps.length > 0 && steps.every((s) => (s.id === stepId ? true : isDone(s)));
		if (nowAllDone) {
			// Finished: drop any hold to undo still running on another card, and its hint.
			for (const [id, press] of presses) if (press.done) end(id);
			hintFor = null;
			const r = document.querySelector(`[data-step="${stepId}"]`)?.getBoundingClientRect();
			if (r) floodFrom = { x: ((r.left + r.width / 2) / innerWidth) * 100, y: ((r.top + r.height / 2) / innerHeight) * 100 };
			cue('allDone', sound);
			celebrate = true;
			celebratedAt = Date.now();
			clearTimeout(celebrateTimer);
			celebrateTimer = setTimeout(() => (celebrate = false), 30000);
		} else cue(done ? 'tick' : 'untick', sound);
		if (done) {
			popped = stepId;
			setTimeout(() => popped === stepId && (popped = null), 600);
		}
		const body = new FormData();
		body.set('stepId', String(stepId));
		body.set('done', done ? '1' : '0');
		try {
			const res = await fetch('?/toggle', { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
			const result = deserialize(await res.text());
			if (result.type !== 'success') throw new Error(result.type);
			await invalidateAll();
		} catch {
			cue('error', sound);
			celebrate = false;
		}
		pending.delete(stepId);
	}

	// One gesture per card: pointer down → (hold timer if done) → up inside the card (with slop).
	type Press = { pointerId: number; done: boolean; timer?: ReturnType<typeof setTimeout>; fired: boolean };
	const presses = new Map<number, Press>();
	let holding = $state<number | null>(null);

	function down(e: PointerEvent, step: { id: number; done: boolean }) {
		if (allDone || presses.has(step.id) || (lockedUntil.get(step.id) ?? 0) > Date.now()) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		const press: Press = { pointerId: e.pointerId, done: isDone(step), fired: false };
		if (press.done) {
			holding = step.id;
			press.timer = setTimeout(() => {
				press.fired = true;
				holding = null;
				void setDone(step.id, false);
			}, UNDO_HOLD_MS);
		} else {
			// Long or wiggly presses were lost when iOS cancelled the touch; tick while still down.
			press.timer = setTimeout(() => {
				press.fired = true;
				void setDone(step.id, true);
			}, TICK_PRESS_MS);
		}
		presses.set(step.id, press);
	}

	function up(e: PointerEvent, step: { id: number }) {
		const press = presses.get(step.id);
		if (!press || press.pointerId !== e.pointerId) return;
		end(step.id);
		if (press.fired) return;
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const inside = e.clientX > r.left - SLOP_PX && e.clientX < r.right + SLOP_PX && e.clientY > r.top - SLOP_PX && e.clientY < r.bottom + SLOP_PX;
		if (!inside) return;
		if (!press.done) void setDone(step.id, true);
		else showHint(step.id);
	}

	function end(id: number) {
		const press = presses.get(id);
		clearTimeout(press?.timer);
		presses.delete(id);
		if (holding === id) holding = null;
	}

	function showHint(id: number) {
		cue('hint', sound);
		hintFor = id;
		clearTimeout(hintTimer);
		hintTimer = setTimeout(() => (hintFor = null), 2500);
	}

	/** Keyboard / switch access: Enter or Space toggles straight away. */
	function key(e: MouseEvent, step: { id: number; done: boolean }) {
		if (e.detail !== 0) return; // pointer clicks are handled above
		void setDone(step.id, !isDone(step));
	}

	// Grown-ups leave by holding the button at the top, beside the sound button (ADR-56).
	let exitHold = $state(false);
	let exitTimer: ReturnType<typeof setTimeout> | undefined;
	function exitDown(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		exitHold = true;
		exitTimer = setTimeout(() => {
			try {
				localStorage.removeItem(KIDS_KEY);
			} catch {
				/* nothing stored */
			}
			void goto('/planner/routines');
		}, EXIT_HOLD_MS);
	}
	function exitUp() {
		exitHold = false;
		clearTimeout(exitTimer);
	}

	function toggleSound() {
		sound = !sound;
		setSoundOn(sound);
		if (sound) cue('tick', true);
	}

	onMount(() => {
		sound = soundOn();
		// Feel like an app: no pull-to-refresh or rubber-band bounce, no text selection anywhere.
		const root = document.documentElement;
		root.classList.add('kid-app');
		const noSelect = (e: Event) => e.preventDefault();
		document.addEventListener('selectstart', noSelect);
		// No zooming (ADR-55): iPad Safari ignores user-scalable=no, so also cancel its pinch
		// gestures and any two-finger move; touch-action below stops double-tap zoom.
		const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
		const viewportWas = viewport?.content;
		viewport?.setAttribute('content', `${viewportWas ?? 'width=device-width, initial-scale=1'}, maximum-scale=1, user-scalable=no`);
		const noPinch = (e: Event) => e.preventDefault();
		const noTwoFinger = (e: TouchEvent) => {
			if (e.touches.length > 1) e.preventDefault();
		};
		const noCtrlZoom = (e: WheelEvent | KeyboardEvent) => {
			if (!e.ctrlKey && !e.metaKey) return;
			if (e instanceof WheelEvent || ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
		};
		for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, noPinch, { passive: false });
		document.addEventListener('touchmove', noTwoFinger, { passive: false });
		addEventListener('wheel', noCtrlZoom, { passive: false });
		addEventListener('keydown', noCtrlZoom);
		try {
			// This tablet now opens in the kid view until a grown-up leaves it (app.html).
			localStorage.setItem(KIDS_KEY, 'on');
			const saved = Number(localStorage.getItem(KID_KEY));
			if (saved) pickedKid = saved;
		} catch {
			/* no storage: first child, not remembered */
		}
		const es = new EventSource('/api/events');
		es.addEventListener('change', () => invalidateAll());

		// Keep the screen on while the kid view is in use (Screen Wake Lock; HTTPS only, so on the
		// plain-HTTP LAN address the tablet's own Auto-Lock applies). After IDLE_MS with no tap the
		// lock is let go and the iPad's Auto-Lock takes over (a page cannot lock the screen itself).
		// The browser drops the lock when the page is hidden, so take it again on return and on
		// the next tap.
		const IDLE_MS = 15 * 60_000;
		let lock: WakeLockSentinel | null = null;
		let idle: ReturnType<typeof setTimeout> | undefined;
		const keepAwake = async () => {
			clearTimeout(idle);
			idle = setTimeout(() => void lock?.release(), IDLE_MS);
			if (lock || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
			try {
				lock = await navigator.wakeLock.request('screen');
				lock.addEventListener('release', () => (lock = null));
			} catch {
				/* refused (low battery, no user tap yet): try again on the next tap */
			}
		};
		void keepAwake();
		addEventListener('pointerdown', keepAwake);
		// iOS only lets audio start inside a tap end (not a touch start), and drops it again after
		// sleep; re-arm it on every tap so the sound is ready.
		addEventListener('pointerup', unlockAudio, true);
		addEventListener('touchend', unlockAudio, true);

		// Back from sleep: fetch today's state (the date may have rolled over).
		const wake = () => {
			// Hidden: let the audio context go; iOS can leave it silent, and the next tap makes a new one.
			if (document.visibilityState !== 'visible') return releaseAudio();
			void invalidateAll();
			void keepAwake();
		};
		document.addEventListener('visibilitychange', wake);
		return () => {
			root.classList.remove('kid-app');
			document.removeEventListener('selectstart', noSelect);
			if (viewport && viewportWas !== undefined) viewport.content = viewportWas;
			for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.removeEventListener(g, noPinch);
			document.removeEventListener('touchmove', noTwoFinger);
			removeEventListener('wheel', noCtrlZoom);
			removeEventListener('keydown', noCtrlZoom);
			es.close();
			removeEventListener('pointerdown', keepAwake);
			removeEventListener('pointerup', unlockAudio, true);
			removeEventListener('touchend', unlockAudio, true);
			document.removeEventListener('visibilitychange', wake);
			clearTimeout(idle);
			void lock?.release();
		};
	});

	// The burst after the star lands: every star colour, not just this one's (ADR-48).
	// The cards fill the screen (ADR-57): pick the columns that make them biggest for this many
	// cards in the space left under the header. Until measured, CSS's auto-fill columns stand in.
	let kidsEl = $state<HTMLElement>();
	let gridEl = $state<HTMLElement>();
	let columns = $state<number>();
	let rowMin = $state<number>();
	// Rows may shrink this far so a landscape iPad (Safari's toolbars take height) needs no scroll.
	const SHORTEST = 150;
	$effect(() => {
		const grid = gridEl;
		const page = kidsEl;
		const count = routine?.steps.length ?? 0;
		if (!grid || !page) return;
		const fit = () => {
			const css = getComputedStyle(grid);
			const min = parseFloat(css.getPropertyValue('--card-min')) || 230;
			const gap = parseFloat(css.columnGap) || 0;
			// Everything on the page but the cards stays as it is; the cards get the rest.
			const height = innerHeight - (page.offsetHeight - grid.offsetHeight);
			columns = kidColumns(count, grid.clientWidth, height, min, gap);
			const rows = Math.ceil(count / columns);
			const fitH = (height - gap * (rows - 1)) / rows;
			// Shrink rows to fit when that keeps them at least SHORTEST; otherwise it scrolls anyway.
			rowMin = fitH >= SHORTEST ? Math.min(min, Math.floor(fitH)) : min;
		};
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(page);
		ro.observe(grid);
		addEventListener('resize', fit);
		return () => {
			ro.disconnect();
			removeEventListener('resize', fit);
		};
	});
	const STARS = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * 360, d: 200 + (i % 3) * 80, c: STAR_COLOURS[i % STAR_COLOURS.length] }));
</script>

<svelte:head><title>Family Hub · Kids</title></svelte:head>

<div class="kids" bind:this={kidsEl} oncontextmenu={(e) => e.preventDefault()} role="presentation">
	<header class="top">
		{#if data.kids.length > 1}
			<div class="who" role="tablist" aria-label="Who is ticking">
				{#each data.kids as k, i (k.id)}
					<button role="tab" class="kid tone-{personTone(i)}" aria-selected={kid?.id === k.id} onclick={() => pickKid(k.id)}>
						<span class="face"><Glyph name={k.icon} size={40} /></span>{k.name}
					</button>
				{/each}
			</div>
		{:else if kid}
			<div class="who solo tone-{personTone(0)}"><span class="face"><Glyph name={kid.icon} size={40} /></span><h1>{kid.name}</h1></div>
		{/if}
		<button
			class="exit"
			class:on={exitHold}
			style:--hold={`${EXIT_HOLD_MS}ms`}
			onpointerdown={exitDown}
			onpointerup={exitUp}
			onpointercancel={exitUp}
			onpointerleave={exitUp}
			aria-label="Grown-ups: hold to leave"
		>
			<span class="fill"></span><Glyph name="settings" size={20} />Grown-ups · hold
		</button>
		<button class="sound" onclick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Sound on' : 'Sound off'}>
			<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
				><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />{#if sound}<path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />{:else}<path d="m16 9 6 6m0-6-6 6" />{/if}</svg
			>
		</button>
	</header>

	{#if !kid}
		<p class="empty">No children set up yet. A grown-up can add one in Settings → Members.</p>
	{:else if !routine}
		<p class="empty"><Glyph name="sun" size={64} /><br />Nothing to do today!</p>
	{:else}
		<div class="progress">
			{#if kid.routines.length > 1}
				<div class="routines" role="tablist" aria-label="Routine">
					{#each kid.routines as r (r.id)}
						<button role="tab" aria-selected={routine.id === r.id} onclick={() => ((pickedRoutine = r.id), cue('hint', sound))}>
							{r.name}{#if r.running}<span class="now">now</span>{/if}
						</button>
					{/each}
				</div>
			{:else}
				<h2 class="rname">{routine.name}</h2>
			{/if}

			<!-- Yellow as they light up, and still yellow once finished (ADR-50). -->
			<div class="stars" role="img" aria-label={`${doneCount} of ${routine.steps.length} done`}>
				{#each routine.steps as s (s.id)}
					<span class="star" class:lit={isDone(s)}><Glyph name="star" size={34} /></span>
				{/each}
			</div>
		</div>
		<ul class="grid" class:picture={kid.picture} bind:this={gridEl} style:grid-template-columns={columns ? `repeat(${columns}, minmax(0, 1fr))` : undefined} style:grid-auto-rows={rowMin ? `minmax(${rowMin}px, 1fr)` : undefined}>
			{#each routine.steps as s, i (s.id)}
				{@const done = isDone(s)}
				<li>
					<button
						class="step tone-{toneAt(i)}"
						data-step={s.id}
						class:done
						class:locked={allDone}
						class:pop={popped === s.id}
						class:holding={holding === s.id}
						class:wiggle={hintFor === s.id}
						aria-pressed={done}
						aria-disabled={allDone}
						aria-label={allDone ? `${s.title}, done.` : done ? `${s.title}, done. Hold to undo.` : s.title}
						style:--hold={`${UNDO_HOLD_MS}ms`}
						onpointerdown={(e) => down(e, s)}
						onpointerup={(e) => up(e, s)}
						onpointercancel={() => end(s.id)}
						onclick={(e) => key(e, s)}
					>
						<span class="icon"><StepPicture name={s.icon} /></span>
						<span class="title">{s.title}</span>
						<span class="badge" aria-hidden="true"><Glyph name="check" size={36} /></span>
						{#if hintFor === s.id}<span class="hint">Hold to undo</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	{#if celebrate}
		<!-- ADR-48: the colour floods the screen from the last card, then pulls back into the star. -->
		<button class="party" class:rainbow class:christmas onclick={closeParty} aria-label="All done! Tap to close" style:--star={starVar} style:--fx={`${floodFrom.x}%`} style:--fy={`${floodFrom.y}%`}>
			<span class="flood" aria-hidden="true"></span>
			<span class="burst" aria-hidden="true">
				{#each STARS as st, i (i)}
					<span class="fly" style:--tone={`var(--${st.c})`} style:--a={`${st.a}deg`} style:--d={`${st.d}px`}><Glyph name="star" size={48} /></span>
				{/each}
			</span>
			{#if christmas}
				<span class="festive-decor" aria-hidden="true">
					<svg class="cane cane-left" viewBox="0 0 100 210"><path d="M70 190V58C70 15 18 15 18 58" fill="none" stroke="#fffaf0" stroke-width="25" stroke-linecap="round"/><path d="M70 190V58C70 15 18 15 18 58" fill="none" stroke="#c82d38" stroke-width="25" stroke-linecap="butt" stroke-dasharray="16 17"/></svg>
					<svg class="cane cane-right" viewBox="0 0 100 210"><path d="M70 190V58C70 15 18 15 18 58" fill="none" stroke="#fffaf0" stroke-width="25" stroke-linecap="round"/><path d="M70 190V58C70 15 18 15 18 58" fill="none" stroke="#c82d38" stroke-width="25" stroke-linecap="butt" stroke-dasharray="16 17"/></svg>
					<span class="festive-icon present">🎁</span>
					<span class="festive-icon snow snow-one">❄</span><span class="festive-icon snow snow-two">❄</span><span class="festive-icon snow snow-three">✦</span>
				</span>
			{/if}
			<span class="big" class:christmas-tree={christmas}>
				<span class="halo" aria-hidden="true"></span>
				{#if christmas}
					<span class="rainbow-star christmas-star tree-star" style:--s="105px" aria-hidden="true"><span></span></span>
					<svg class="tree-picture" viewBox="0 0 280 250" aria-hidden="true">
						<path d="M120 218h40v30h-40z" fill="#9b6039"/>
						<path d="M140 4 78 83h26L48 150h28L18 223h244l-58-73h28l-56-67h26z" fill="#23834e" stroke="#17663b" stroke-width="5" stroke-linejoin="round"/>
						<path d="M93 74q47 28 94 0M69 139q71 38 142 0M48 201q92 38 184 0" fill="none" stroke="#f4c64c" stroke-width="6" stroke-linecap="round"/>
						<g fill="#c82d38"><circle cx="111" cy="95" r="7"/><circle cx="170" cy="118" r="7"/><circle cx="91" cy="169" r="7"/><circle cx="196" cy="184" r="7"/></g>
						<g fill="#fff5da"><circle cx="153" cy="69" r="6"/><circle cx="119" cy="142" r="6"/><circle cx="157" cy="190" r="6"/></g>
					</svg>
				{:else if rainbow}<span class="rainbow-star" style:--s="300px" aria-hidden="true"><span></span></span>{:else}<Glyph name="star" size={300} />{/if}
			</span>
			<span class="cname">{starName}</span>
			<span class="yay">All done!</span>
			<span class="sub">Great job, {kid?.name}!</span>
		</button>
	{/if}
	{#if allDone && !celebrate}<p class="finished" class:rainbow class:christmas style:--star={starVar}><span class="small-star">{#if rainbow || christmas}<span class="rainbow-star" class:christmas-star={christmas} style:--s="28px" aria-hidden="true"><span></span></span>{:else}<Glyph name="star" size={28} />{/if}</span> All done! <span class="cname-small">{starName}</span></p>{/if}
</div>

<style>
	:global(html.kid-app),
	:global(html.kid-app body) {
		overscroll-behavior: none;
		/* Scroll only: no pinch or double-tap zoom (ADR-55). */
		touch-action: pan-x pan-y;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	/* A column the height of the screen: the cards take whatever is left (ADR-57). */
	.kids {
		min-height: 100dvh;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		padding: max(16px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
		/* No double-tap zoom, no text selection or iOS callout on long presses. */
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		-webkit-tap-highlight-color: transparent;
	}
	.kids :global(button) {
		-webkit-tap-highlight-color: transparent;
		touch-action: manipulation;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 14px;
	}
	.who {
		display: flex;
		gap: 12px;
		flex: 1;
		min-width: 0;
		flex-wrap: wrap;
		align-items: center;
	}
	.who h1 {
		margin: 0;
		font-size: 2.4rem;
	}
	.kid {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 12px;
		min-height: 76px;
		padding: 8px 26px 8px 8px;
		font-size: 1.5rem;
		border: 3px solid var(--line-strong);
		background: var(--card);
		color: var(--ink);
	}
	.kid[aria-selected='true'] {
		border-color: var(--tone);
		background: var(--tone-soft);
		color: var(--tone-ink);
	}
	.face {
		width: 60px;
		height: 60px;
		border-radius: var(--radius-round);
		display: grid;
		place-items: center;
		background: var(--tone);
		color: var(--card);
		--glyph-bg: var(--card);
		--glyph-bg-opacity: 0.45;
	}
	.sound {
		flex: none;
		width: 68px;
		height: 68px;
		padding: 0;
		display: grid;
		place-items: center;
		background: var(--card);
		color: var(--ink);
		border: 2px solid var(--line-strong);
	}
	.sound[aria-pressed='false'] {
		color: var(--muted);
	}
	.progress {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
	}
	.routines {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.routines button {
		min-height: 64px;
		padding: 10px 28px;
		font-size: 1.35rem;
		background: var(--card);
		color: var(--ink);
		border: 3px solid var(--line-strong);
		display: inline-flex;
		align-items: center;
		gap: 10px;
	}
	.routines button[aria-selected='true'] {
		background: var(--ink);
		border-color: var(--ink);
		color: var(--card);
	}
	.now {
		font-size: var(--text-xs);
		padding: 2px 10px;
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--on-accent);
	}
	.rname {
		font-size: 2rem;
		margin: 0;
	}
	.stars {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin: 0;
		color: var(--line-strong);
		--glyph-bg-opacity: 0.6;
	}
	.star {
		display: grid;
		transition: transform 0.3s cubic-bezier(0.3, 1.8, 0.5, 1);
	}
	.star.lit {
		color: var(--sun);
		--glyph-bg: var(--sun);
		transform: scale(1.15);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		--card-min: 230px;
		grid-template-columns: repeat(auto-fill, minmax(var(--card-min), 1fr));
		/* Rows share the screen's leftover height, never shorter than a card; past that it scrolls. */
		flex: 1;
		grid-auto-rows: minmax(var(--card-min), 1fr);
		gap: 20px;
	}
	.grid > li {
		display: flex;
	}
	.grid.picture {
		--card-min: 260px;
	}
	.step {
		position: relative;
		flex: 1;
		width: 100%;
		min-height: 0;
		padding: 12px 14px 14px;
		border-radius: 32px;
		border: 4px solid var(--tone);
		background: var(--tone-soft);
		color: var(--tone-ink);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		box-shadow: 0 8px 0 color-mix(in srgb, var(--tone) 55%, transparent);
		transition:
			transform 0.12s ease,
			box-shadow 0.12s ease,
			background 0.2s,
			opacity 0.2s;
		overflow: hidden;
		--glyph-bg: var(--tone);
		--glyph-bg-opacity: 0.48;
		/* The picture grows with the card (ADR-57). */
		container-type: size;
	}
	.step:active {
		transform: translateY(6px) scale(0.98);
		box-shadow: 0 2px 0 color-mix(in srgb, var(--tone) 55%, transparent);
	}
	.icon {
		width: 80%;
		height: 74cqh;
		min-height: 0;
	}
	.picture .icon {
		height: 82cqh;
	}
	.title {
		overflow-wrap: anywhere;
		flex: none;
		max-width: 100%;
		font-size: 1.7rem;
		font-weight: 700;
		line-height: 1.15;
		text-align: center;
	}
	.picture .title {
		font-size: 1.3rem;
	}
	.badge {
		position: absolute;
		top: 14px;
		right: 14px;
		width: 58px;
		height: 58px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: transparent;
		transition:
			transform 0.3s cubic-bezier(0.3, 1.8, 0.5, 1),
			background 0.2s;
	}
	.step.done {
		background: var(--card);
		border-color: var(--line-strong);
		box-shadow: 0 8px 0 var(--line);
	}
	/* Finished routine: nothing left to press, so a card no longer gives under the finger. */
	.step.locked {
		cursor: default;
	}
	.step.locked:active {
		transform: none;
		box-shadow: 0 8px 0 var(--line);
	}
	.step.done .icon,
	.step.done .title {
		opacity: 0.45;
	}
	.step.done .title {
		text-decoration: line-through;
		text-decoration-thickness: 4px;
		text-decoration-color: var(--tone);
	}
	.step.done .badge {
		background: var(--tone);
		color: var(--card);
		transform: scale(1.25);
		--glyph-bg-opacity: 0;
	}
	.step.pop {
		animation: pop 0.5s cubic-bezier(0.3, 1.8, 0.5, 1);
	}
	@keyframes pop {
		0% {
			transform: scale(0.94);
		}
		50% {
			transform: scale(1.06);
		}
		100% {
			transform: scale(1);
		}
	}
	/* Holding a done card: a fill rises; at the top it unticks. */
	.step::after {
		content: '';
		position: absolute;
		inset: auto 0 0 0;
		height: 0;
		background: color-mix(in srgb, var(--tone) 30%, transparent);
		pointer-events: none;
	}
	.step.holding::after {
		height: 100%;
		transition: height var(--hold) linear;
	}
	.step.wiggle {
		animation: wiggle 0.4s ease;
	}
	@keyframes wiggle {
		25% {
			transform: rotate(-2deg);
		}
		75% {
			transform: rotate(2deg);
		}
	}
	.hint {
		position: absolute;
		bottom: 12px;
		left: 50%;
		transform: translateX(-50%);
		white-space: nowrap;
		padding: 6px 16px;
		border-radius: 999px;
		background: var(--ink);
		color: var(--card);
		font-size: 1.05rem;
	}
	.empty {
		text-align: center;
		font-size: 2rem;
		font-family: var(--serif);
		margin-top: 18vh;
		color: var(--muted);
	}
	.finished {
		text-align: center;
		font-family: var(--serif);
		font-size: 2rem;
		color: var(--ink);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
	}
	/* Same colour as the big star that just went. */
	.small-star {
		display: inline-flex;
		color: var(--star, var(--sun));
		--glyph-bg: var(--star, var(--sun));
		--glyph-bg-opacity: 0.5;
	}
	/* In the top bar, before the sound button (ADR-56), so the cards end square at the bottom. */
	.exit {
		position: relative;
		flex: none;
		margin-left: auto;
		overflow: hidden;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 8px 14px;
		font-size: var(--text-sm);
		background: var(--card);
		color: var(--muted);
		border: 1.5px solid var(--line-strong);
		opacity: 0.7;
	}
	.exit .fill {
		position: absolute;
		inset: 0 100% 0 0;
		background: var(--line-strong);
		z-index: -1;
	}
	.exit {
		isolation: isolate;
	}
	/* Phone (width only, ADR-53). */
	@media (max-width: 640px) {
		.top {
			flex-wrap: wrap;
			justify-content: space-between;
		}
		.who {
			flex-basis: 100%;
		}
		.kids {
			padding: max(14px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
		}
		.kid {
			min-height: 60px;
			gap: 10px;
			padding: 6px 18px 6px 6px;
			font-size: 1.2rem;
		}
		.face {
			width: 46px;
			height: 46px;
		}
		.who h1 {
			font-size: 2rem;
		}
		.sound {
			width: 56px;
			height: 56px;
		}
		.routines button {
			flex: 1 1 auto;
			justify-content: center;
			min-height: 56px;
			padding: 8px 18px;
			font-size: 1.15rem;
		}
	}
	.exit.on .fill {
		inset: 0 0 0 0;
		transition: inset var(--hold) linear;
	}
	.party {
		position: fixed;
		inset: 0;
		z-index: 10;
		overflow: hidden;
		border: none;
		border-radius: 0;
		/* What is left once the flood has gone: a faint wash of the star's colour. */
		background: color-mix(in srgb, color-mix(in srgb, var(--star) 16%, var(--bg)) 92%, transparent);
		backdrop-filter: blur(6px);
		color: var(--ink);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		animation: fade 0.3s ease;
	}
	/* Whole screen in the colour, from the card just ticked... */
	/* A circle centred on the card, big enough to cover the screen from any corner, scaled up from
	   nothing. Transform only (no clip-path or var() in the keyframes): cheap and safe in Safari. */
	.flood {
		position: absolute;
		left: var(--fx);
		top: var(--fy);
		width: 300vmax;
		height: 300vmax;
		margin: -150vmax 0 0 -150vmax;
		border-radius: 50%;
		background: var(--star);
		transform: scale(0);
		animation:
			flood 0.5s cubic-bezier(0.5, 0, 0.6, 1) forwards,
			gone 0s 0.62s forwards;
		pointer-events: none;
	}
	@keyframes flood {
		to {
			transform: scale(1);
		}
	}
	@keyframes gone {
		to {
			opacity: 0;
		}
	}
	/* ...then the star, big enough to cover it, shrinks to size. Solid, twice the old 150 px. */
	.big {
		color: var(--star, var(--sun));
		--glyph-bg: var(--star, var(--sun));
		--glyph-bg-opacity: 1;
		opacity: 0;
		will-change: transform;
		animation: retract 0.85s 0.6s cubic-bezier(0.7, 0, 0.25, 1.25) forwards;
	}
	@keyframes retract {
		from {
			opacity: 1;
			transform: scale(18);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}
	.yay,
	.sub,
	.cname {
		animation: rise 0.4s 1.3s both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
	/* While it stays up, a glow in the star's own colour slowly breathes behind it. Transform and
	   opacity only, so it is cheap on a tablet. */
	.big {
		position: relative;
		isolation: isolate;
		display: grid;
		place-items: center;
	}
	.halo {
		position: absolute;
		top: 50%;
		left: 50%;
		z-index: -1;
		pointer-events: none;
		width: 640px;
		height: 640px;
		margin: -320px;
		border-radius: 50%;
		background: radial-gradient(circle, color-mix(in srgb, var(--star) 45%, transparent), transparent 70%);
		animation: breathe 4s 1.3s ease-in-out infinite alternate both;
	}
	@keyframes breathe {
		from {
			transform: scale(0.9);
			opacity: 0.6;
		}
		to {
			transform: scale(1.1);
			opacity: 1;
		}
	}
	.yay {
		font-family: var(--serif);
		font-variation-settings: 'SOFT' 100, 'WONK' 1;
		font-weight: 700;
		font-size: 4.5rem;
		line-height: 1;
	}
	.sub {
		font-size: 1.6rem;
		color: var(--muted);
	}
	/* The colour's name under the star (ADR-51), in a darker shade of it so pale ones still read. */
	.cname {
		font-family: var(--serif);
		font-variation-settings: 'SOFT' 100, 'WONK' 1;
		font-weight: 700;
		font-size: 2.2rem;
		line-height: 1;
		color: color-mix(in srgb, var(--star) 65%, var(--ink));
		margin-top: 6px;
	}
	/* Rainbow (ADR-52): the flood is a colour wheel, the star is masked from a turning one. */
	.party.rainbow .flood {
		background: var(--rainbow);
	}
	.party.christmas { background: radial-gradient(ellipse at center, #fff9db 0%, #e6f4e8 70%, #cce9d5 100%); }
	.festive-decor { position: absolute; inset: 0; pointer-events: none; animation: rise 0.5s 1.2s both; }
	.cane { position: absolute; width: clamp(65px, 13vw, 140px); height: auto; top: 27%; filter: drop-shadow(0 5px 3px #36664433); }
	.cane-left { left: 12%; transform: rotate(-25deg); }
	.cane-right { right: 12%; transform: scaleX(-1) rotate(-25deg); }
	.festive-icon { position: absolute; line-height: 1; }
	.big.christmas-tree { display: flex; flex-direction: column; gap: 0; }
	.tree-star { z-index: 1; margin-bottom: -17px; }
	.tree-picture { display: block; width: min(280px, 38vw); height: auto; }
	.present { right: 9%; bottom: 12%; font-size: clamp(45px, 9vw, 100px); }
	.snow { color: #fff; text-shadow: 0 1px 5px #6fb89a; font-size: clamp(30px, 5vw, 65px); }
	.snow-one { left: 24%; top: 12%; } .snow-two { right: 22%; top: 10%; } .snow-three { right: 8%; top: 42%; color: #e6b931; }
	.party.christmas .flood { background: conic-gradient(#bc2635, #f4c64c, #23834e, #bc2635); }
	.rainbow-star {
		display: block;
		position: relative;
		width: var(--s);
		height: var(--s);
		overflow: hidden;
		mask: var(--star-mask) center / contain no-repeat;
		-webkit-mask: var(--star-mask) center / contain no-repeat;
	}
	.rainbow-star > span {
		position: absolute;
		inset: -25%;
		background: var(--rainbow);
		animation: turn 6s linear infinite;
	}
	.christmas-star > span { background: conic-gradient(#bc2635, #f4c64c, #23834e, #bc2635, #f4c64c, #23834e, #bc2635); }
	@keyframes turn {
		to {
			transform: rotate(360deg);
		}
	}
	.rainbow .cname,
	.rainbow .cname-small {
		background: linear-gradient(90deg, var(--tomato), var(--sun), var(--leaf), var(--sky), var(--plum), var(--berry));
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
	}
	.cname-small {
		font-family: var(--sans);
		font-size: 1.1rem;
		font-weight: 600;
		color: color-mix(in srgb, var(--star, var(--sun)) 65%, var(--ink));
	}
	.burst {
		position: absolute;
		top: 50%;
		left: 50%;
	}
	.fly {
		position: absolute;
		left: -24px;
		top: -24px;
		color: var(--tone);
		--glyph-bg: var(--tone);
		opacity: 0;
		animation: fly 1.2s 1.35s cubic-bezier(0.1, 0.8, 0.3, 1) forwards;
	}
	@keyframes fly {
		from {
			transform: rotate(var(--a)) translateY(0) scale(0.3);
			opacity: 1;
		}
		to {
			transform: rotate(var(--a)) translateY(calc(-1 * var(--d) - 120px)) scale(1);
			opacity: 0;
		}
	}

	@keyframes fade {
		from {
			opacity: 0;
		}
	}
	/* Reduce Motion calms the cards only. The "All done!" moment always plays in full: the owner's
	   iPad has Reduce Motion on and wants the flood anyway (ADR-48). */
	@media (prefers-reduced-motion: reduce) {
		.step,
		.step.pop,
		.step.wiggle {
			animation: none;
			transition: none;
		}
	}
</style>
