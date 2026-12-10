<script lang="ts">
	import BackLink from '$lib/components/BackLink.svelte';
	import '$lib/theme.css';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Glyph from '$lib/components/Glyph.svelte';
	import { sideOf } from '$lib/lists-side';
	let { children } = $props();

	// Offline (installed app, no signal): show the last saved copy read-only. Links become full
	// page loads so the service worker can answer them; changes are blocked with a note.
	let offline = $state(false);
	let blocked = $state(false);
	onMount(() => {
		const sync = () => {
			offline = !navigator.onLine;
			if (!offline) blocked = false;
		};
		const stopOfflineSubmit = (e: SubmitEvent) => {
			if (!navigator.onLine) {
				e.preventDefault();
				e.stopImmediatePropagation();
				blocked = true;
			}
		};
		sync();
		addEventListener('online', sync);
		addEventListener('offline', sync);
		addEventListener('submit', stopOfflineSubmit, true);
		return () => {
			removeEventListener('online', sync);
			removeEventListener('offline', sync);
			removeEventListener('submit', stopOfflineSubmit, true);
		};
	});
	// Navigation (ADR-45, ADR-53). Phones (640 px and narrower) get five tabs in a bottom bar:
	// Home, Calendar, Lists, Tasks, Notes; Routines opens from Home with a "‹ Home" back link.
	// From tablet width the header shows six: Routines joins after Home. Settings (and its setup
	// pages) is the gear in the header. Notes and Gifts share the Notes tab behind a switch.
	const NOTES_SIDE = 'fh-notes-side';
	const SIDES = [
		['notes', 'Notes'],
		['gifts', 'Gifts']
	] as const;
	let notesHref = $state('/planner/notes');
	const tabs = $derived([
		['/planner', 'Home', 'home'],
		['/planner/calendar', 'Calendar', 'calendar'],
		['/planner/lists', 'Lists', 'cart'],
		['/planner/tasks', 'Tasks', 'check'],
		[notesHref, 'Notes', 'note']
	]);
	const links = $derived([tabs[0], ['/planner/routines', 'Routines', 'star'], ...tabs.slice(1)]);
	const at = (href: string) => page.url.pathname === href;
	const under = (href: string) => at(href) || page.url.pathname.startsWith(href + '/');
	// Setup lives behind the gear: Settings, its pages, and a routine's or plan's editor
	// (/planner/routines/<id>, reached from a member).
	const setupPages = ['/planner/members', '/planner/schedule', '/planner/devices'];
	const inSettings = $derived(under('/planner/settings') || setupPages.some(under) || (under('/planner/routines') && !at('/planner/routines')));
	// The layout draws "‹ Settings" on the top setup pages only; deeper pages draw their own back link.
	const setupTop = $derived(setupPages.some(at));
	// Which side of the Notes tab this page is on, if any.
	const side = $derived(SIDES.find(([s]) => under(`/planner/${s}`))?.[0] ?? null);
	// The switch shows on the two index pages only, not on a note or a person.
	const onIndex = $derived(side !== null && page.url.pathname === `/planner/${side}`);
	// An item's page lives under /planner/lists; a to-do item belongs to the Tasks tab.
	const itemKind = $derived(under('/planner/lists/item') ? (page.data as { list?: { kind: string } }).list?.kind : undefined);
	// `bar`: the phone tab bar, where Routines has no tab of its own and lights Home.
	const active = (href: string, bar = false) =>
		href === '/planner'
			? at('/planner') || (bar && at('/planner/routines'))
			: href === '/planner/routines'
				? at('/planner/routines')
				: href === notesHref
					? side !== null
					: href === '/planner/lists' && itemKind
						? sideOf(itemKind) === 'lists'
						: href === '/planner/tasks' && itemKind
							? sideOf(itemKind) === 'tasks'
							: under(href);
	// The Notes tab goes back to whichever side (notes or gifts) this phone used last.
	onMount(() => {
		try {
			const kept = localStorage.getItem(NOTES_SIDE);
			if (SIDES.some(([s]) => s === kept)) notesHref = `/planner/${kept}`;
		} catch {
			/* no storage: notes */
		}
	});
	$effect(() => {
		if (!side) return;
		notesHref = `/planner/${side}`;
		try {
			localStorage.setItem(NOTES_SIDE, side);
		} catch {
			/* private mode: not remembered */
		}
	});
	const signedIn = $derived(!page.url.pathname.startsWith('/planner/login'));
	// Kid view: full screen on a tablet, no Planner header or tabs (ADR-27).
	const kids = $derived(under('/planner/kids'));
</script>

<svelte:head><title>Family Hub · Planner</title></svelte:head>

{#if kids}
	{#if offline}<p class="offline kid-offline" role="status">No internet. Ticks need a connection.</p>{/if}
	{@render children()}
{:else}
<div class="shell" data-sveltekit-reload={offline ? '' : 'off'}>
	{#if offline}
		<p class="offline" role="status">
			Offline: showing the last saved copy.{blocked ? ' Changes need a connection.' : ''}
		</p>
	{/if}
	<header class="bar">
		<a class="mark" href="/planner"><Glyph name="sun" size={26} />Family Hub</a>
		{#if signedIn}
			<nav class="links" aria-label="Planner pages">
				{#each links as [href, label] (href)}
					<a {href} class:on={active(href)} aria-current={active(href) ? 'page' : undefined}>{label}</a>
				{/each}
			</nav>
			<a class="gear" class:on={inSettings} href="/planner/settings" aria-label="Settings" aria-current={inSettings ? 'page' : undefined}><Glyph name="settings" size={26} /></a>
		{/if}
	</header>
	<main>
		{#if setupTop}<BackLink href="/planner/settings" label="Settings" />{/if}
		<!-- Routines is in the header nav from tablet width; only phones need the way back. -->
		{#if at('/planner/routines')}<BackLink href="/planner" label="Home" class="phone-only" />{/if}
		{#if under('/planner/calendar/search')}<BackLink href="/planner/calendar" label="Calendar" />{/if}
		{#if onIndex}
			<nav class="side" aria-label="Notes and gifts">
				{#each SIDES as [s, label] (s)}
					<a href={`/planner/${s}`} class:on={side === s} aria-current={side === s ? 'page' : undefined}>{label}</a>
				{/each}
			</nav>
		{/if}
		{@render children()}
	</main>
	{#if signedIn}
		<nav class="tabs" aria-label="Planner">
			{#each tabs as [href, label, glyph] (href)}
				<a {href} class:on={active(href, true)} aria-current={active(href, true) ? 'page' : undefined}><Glyph name={glyph} size={26} /><span>{label}</span></a>
			{/each}
		</nav>
	{/if}
</div>
{/if}

<style>
	/* Breakpoints: phone max-width 640px, tablet min-width 641px, wide min-width 1024px
	   (theme.css, docs/design.md). Width only, never display-mode (ADR-53). */
	.shell {
		max-width: var(--page-max);
		margin: 0 auto;
		/* Safe areas: the installed app runs full screen (notch, home bar, iPad status bar). */
		padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
	}
	/* A reading page wraps itself in .narrow: the whole column, back link included, stays narrow. */
	main:has(> :global(.narrow)) {
		max-width: var(--read-max);
		margin-inline: auto;
	}
	.offline {
		position: sticky;
		top: 0;
		z-index: 3;
		margin: 0 -16px;
		padding: 8px 16px;
		background: var(--ink);
		color: var(--bg);
		font-weight: 600;
		font-size: var(--text-sm);
	}
	.kid-offline {
		margin: 0;
		text-align: center;
		font-size: 1.1rem;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: 0 18px;
		flex-wrap: wrap;
		padding: 6px 0;
		margin-bottom: 8px;
	}
	.mark {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		color: var(--ink);
		text-decoration: none;
		font-family: var(--serif);
		font-variation-settings: 'SOFT' 100, 'WONK' 1;
		font-weight: 650;
		font-size: 1.25rem;
		--glyph-bg: var(--sun);
		--glyph-bg-opacity: 1;
	}
	.mark :global(.glyph) {
		color: var(--sun-ink);
	}
	/* One active treatment for every navigation control (header links, gear, tab bar):
	   ink, with a 2.5px accent underline; an icon also takes an accent back layer. */
	/* Every link is at least 44 × 44: the space between words is the links' own padding. */
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 4px;
		align-items: center;
		margin: 0 -7px 0 auto;
	}
	.links a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		padding: 0 7px;
		box-sizing: border-box;
		color: var(--muted);
		text-decoration: none;
		font-weight: 600;
	}
	.links a.on,
	.tabs a.on span {
		text-decoration: underline 2.5px var(--accent);
		text-underline-offset: 7px;
	}
	.links a.on {
		color: var(--ink);
	}
	/* Settings: a plain gear at the right of the header, on every page (ADR-43). */
	.gear {
		position: relative;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: 0 -10px 0 0;
		color: var(--muted);
		--glyph-bg-opacity: 0.18;
	}
	.gear.on,
	.tabs a.on {
		color: var(--ink);
		--glyph-bg: var(--accent);
		--glyph-bg-opacity: 0.35;
	}
	.gear.on::after {
		content: '';
		position: absolute;
		left: 12px;
		right: 12px;
		bottom: 2px;
		height: 2.5px;
		border-radius: var(--radius-pill);
		background: var(--accent);
	}
	.tabs {
		display: none;
	}
	/* Lists · Notes · Gifts: plain words, one accent underline, a hairline under the row (ADR-39). */
	.side {
		display: flex;
		gap: 24px;
		margin: 0 0 14px;
		border-bottom: 1px solid var(--line-strong);
	}
	.side a {
		display: flex;
		align-items: center;
		min-height: 44px;
		margin-bottom: -1px;
		border-bottom: 2.5px solid transparent;
		color: var(--muted);
		text-decoration: none;
		font-weight: 600;
		font-size: 1.05rem;
	}
	.side a.on {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}
	/* Phone: a bottom tab bar. `.desk-only` never shows here (Devices, Simulator); `.setup`
	   shows only when Settings → "Show setup tools on this phone" is on (day-type chips, Members,
	   Schedule). `.phone-only` is the reverse of `.desk-only`. By width only: an installed
	   tablet gets the tablet layout (ADR-53). */
	@media (max-width: 640px) {
		:global(.desk-only),
		:global(:root:not([data-setup='on']) .setup) {
			display: none !important;
		}
		.links {
			display: none;
		}
		.gear {
			margin-left: auto;
		}
		.bar {
			padding: max(4px, env(safe-area-inset-top)) 0 0;
		}
		.shell {
			padding-top: 0;
			padding-bottom: calc(96px + env(safe-area-inset-bottom));
		}
		.tabs {
			display: grid;
			grid-template-columns: repeat(5, minmax(0, 1fr));
			position: fixed;
			left: 0;
			right: 0;
			bottom: 0;
			z-index: 2;
			background: color-mix(in srgb, var(--card) 94%, transparent);
			backdrop-filter: blur(10px);
			border-top: 1px solid var(--line);
			padding: 6px max(8px, env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
		}
		.tabs a {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 2px;
			padding: 6px 0;
			color: var(--muted);
			text-decoration: none;
			font-size: var(--text-xs);
			font-weight: 500;
			--glyph-bg-opacity: 0.18;
		}
		.tabs a.on {
			font-weight: 700;
		}
		.tabs a.on span {
			text-underline-offset: 4px;
		}
	}
	@media (min-width: 641px) {
		:global(.phone-only) {
			display: none !important;
		}
	}
</style>
