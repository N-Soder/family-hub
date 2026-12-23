# Design standard

One look for every Family Hub surface. Chosen by the owner 2026-10-31 ("Storybook" over two
other mockups; ADR-20). The Planner PWA, the wall and the Board (`/board`, ADR-30) use it.

## Type
| Role | Font | Notes |
|---|---|---|
| Headings, page titles, routine names, the wordmark | **Fraunces** (variable, OFL) | `'SOFT' 100, 'WONK' 1`, weight 650 |
| Everything else | **Outfit** (variable, OFL) | body 400–500, labels 600, emphasis 700 |

Files and licences: `src/lib/fonts/` (latin subset from Fontsource), declared in
`src/lib/theme.css`. Vite bundles them under `/_app/immutable/assets/`, which is public
through the tunnel and cached by the service worker. No Google Fonts requests.

Sizes are tokens in `theme.css`; use them, not raw numbers. Body text is 16px (1rem). The kid
view and the Board keep their own larger sizes (read from across a room); the wordmark is 1.25rem.

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 0.8rem | eyebrows, tab labels, tiny notes |
| `--text-sm` | 0.875rem | meta under a row: due, counts, times, hints |
| `--text-md` | 1.0625rem (17px) | row titles, inputs (17px so iOS does not zoom) |
| `--text-lg` | 1.4rem | section heads (`h2`) |
| `--text-xl` | 2.1rem | page titles (`h1`) |

Corners: `--radius-sm` 10px (small controls in a row), `--radius-md` 14px (inputs, icon chips,
menus), `--radius-lg` 22px (cards), `--radius-pill` 999px (buttons, choices), `--radius-round`
50% (ticks, avatars, dots).

## Colour
Warm paper ground with saturated tones, not pastels. All tokens are in `src/lib/theme.css`.
Light only: there is no dark set, whatever the device setting (ADR-42).

| Token | Light | Use |
|---|---|---|
| `--bg` / `--card` | `#fff8ee` / `#fff` | page / cards |
| `--ink` / `--muted` | `#23253a` / `#6a6458` | text |
| `--accent` | tomato `#e2553e` | ticks, primary buttons, the active underline |
| tones | tomato, teal, marigold (`sun`), plum, sky, tangerine, leaf, berry, aqua, rose, lime, periwinkle | `.tone-0`…`.tone-11` set `--tone`, `--tone-soft`, `--tone-ink` (ADR-54) |

Lists of things (steps, lists, notes, gifts, day types) cycle all twelve tones by position before
one repeats: `toneAt(i)` from `src/lib/tones.ts`, never `% 5`. The order keeps hue neighbours apart;
the first five are the original tones. People (children, members) use `personTone(i)`: marigold,
then teal, plum, sky, tomato, then the rest. Shops keep their stored tone (only 0–4: at most four).
The twelve are also the "All done!" star colours (ADR-51). The wall stays grey (e-paper).
Coloured text uses the `-ink` shade (4.5:1 on its soft fill and on the page).

## Icons
**Phosphor, duotone** (MIT, `@phosphor-icons/core` 2.1.1, dev dependency only).
- `scripts/build-icons.ts` writes `tesserae/paint/icons.json`, the one icon file for the wall,
  `/sim` and the Planner (`$lib/glyphs`): `{ bg, fg, bold }` on a 256 grid, plus `$ui` (interface
  icons, not offered in pickers). Add a name to `PICK` and re-run it (`npm install` first: Phosphor
  is a dev dependency). It also rebuilds `tesserae/pages/wall.json`, which embeds the icons; commit
  all three files.
- Gaps are hand-drawn in the script (`CUSTOM`, 16-unit round stroke): so far `apple`, `bottle`,
  `swimsuit` (a one-piece).
  Still missing from Phosphor: toothbrush, hairbrush, sunscreen, teddy.
- Swimming: `swim` (pool ladder), `swimmer` (Phosphor `person-simple-swim`), `goggles`
  (Phosphor `goggles`), `swimsuit` (drawn).
- `Glyph.svelte` draws the back layer in `--glyph-bg` (default: text colour) at
  `--glyph-bg-opacity` (default 0.3). Step chips set the back layer to the step's tone.
- Sizes on phones: 16–22 inline (16 in a tick), 26 in step chips and tabs, 32 in the child avatar.

## Phone and tablet (ADR-53)
Decided by width only, never `display-mode`. CSS cannot use variables in media queries, so use
these exact values (also at the top of `src/lib/theme.css`):

| Name | Query | What changes |
|---|---|---|
| phone | `@media (max-width: 640px)` | bottom tab bar, one column, `.desk-only` and `.setup` hidden |
| tablet | `@media (min-width: 641px)` | header nav, `.cols-2` and `.split` go two-column, `.phone-only` hidden |
| wide | `@media (min-width: 1024px)` | tablet landscape and computers: roomier gaps |

No other breakpoints, except the Board's TV query (`min-width: 1500px` and `min-aspect-ratio: 3/2`).
The Rainbow and Christmas star switches (ADR-52, ADR-56) hides from 641 px, so it shows only in the phone shell.

**Navigation.** Phones: five tabs, **Home · Calendar · Lists · Tasks · Library**; Routines opens
from Home with a "‹ Home" back link. Tablets: six header links, **Home · Routines · Calendar ·
Lists · Tasks · Library**; Routines lights its own link and has no back link. Settings is a plain
gear at the right of the header on both. Every nav target is at least 44 × 44.

**Active state, one treatment** for header links, the gear and the tab bar (and the plain-word
switches): ink text, a 2.5px accent underline; an icon also takes an accent back layer.
Inactive is muted. No red text, no fill.

**Back links.** One per page, from `BackLink.svelte` (accent text, no box). The layout draws
"‹ Settings" on Members, Schedule and Devices, "‹ Home" on Routines (phones), "‹ Calendar" on
search; any deeper page draws its own and nothing else does.

## Widths and layout
- The shell is `--page-max` (1200px) wide with 16px gutters; content fills it.
- A reading page (a note, a form-only setup page, an item) wraps itself in
  `<div class="narrow">…</div>`: the whole main column, back link and switch included, stays at
  `--read-max` (760px), centred.
- `.cols-2`: two equal columns from tablet width, one on phones. `.split`: a list column
  (2 parts, at least 260px) beside a detail column (3 parts), from tablet width. A child with
  `.span-all` takes the full row. Cards inside lose their bottom margin; the grid gap (14px,
  20px when wide) spaces them.
- Nothing scrolls sideways at any width.

What each screen does from tablet width (641 px):

| Screen | Tablet layout |
|---|---|
| Home | `.cols-2`: routines left, Today and To do right. The temperature in the greeting opens the forecast |
| Lists, Tasks | `.split`: the list, and the tapped item beside it (`?item=<id>`, the item's page as `Item.svelte`, heading `h2`); a hint until one is picked. Phones, new tabs and no-JS open `/planner/lists/item/<id>` |
| Routines | the child picker across; `.split`: the child's card (and "Today is") beside the routines |
| Calendar | full width; month cells list up to three titles, then "+N" (phones: up to three dots) |
| Settings, a member, Schedule | `.cols-2` cards |
| Library, Recipes, a recipe, Notes, a note, Gifts, a person, an idea, an item page, a routine editor, Members, Devices | `.narrow` |
| Login, Board pair | one centred card |

## Shared patterns (in `theme.css`; markup in the comments there)
- **Tick** `.tick-mark`: the one done control. An ink-outlined circle (`--tick-size`, default
  30px) at the left of the row in a 44 × 44 tap area; done = accent fill and a white check.
  As its own button: `<button class="tick-mark" aria-pressed={done} aria-label="Tick …"><Glyph
  name="check" size={16} /></button>`. Inside a row that is the button: `<span class="tick-mark">`
  and the row's `aria-pressed` drives it. Always render the check; CSS shows it when done. Home's
  Home, Tasks, Lists, Routines, the Board and Gifts (bought) all use it.
- **Due** `.due-label`: when a dated item is due, as coloured text, never a pill. Wording comes
  from `dueLabel()` (`src/lib/server/domain/repeat.ts`) everywhere, wall included: "3 days late",
  "Today", "Tomorrow", "In 12 days", "14 Mar". `.late` (overdue) is tomato ink, plain (due soon) is
  marigold ink, `.later` (further off) is muted. Home and the Board get `due` and `late` on each
  to-do; Lists and Tasks get `meta.label` and `meta.state` (`overdue` → `.late`, `later` → `.later`).
- **Disclosure** `details.disclose`: a row that opens a form in place ("Add member", "Add device",
  "Delete item", "Routine settings", a step). No browser triangle, at least 44px, semibold ink label, a muted chevron at the
  right that turns when open. On a card (`details.card.disclose`) the card hugs the row until
  opened. `.danger` marks a destructive one: the label is `--warn`. Section folds inside a list
  ("Later 3", "Ticked 7") stay quiet muted lines (below).
- **Switch** (on/off) `label.switch-row` around `<input type="checkbox" role="switch">`: label left,
  a 52 × 32 track right in a 44px row; on = accent. Still posts `on`. A hint goes in a `.muted`
  span under the label. Used for Settings → "Show setup tools here" and every "Active" / "In use"
  (member, routine, step, baby's plan).
- **Word switch** `.word-switch`: plain words (links or buttons), the current one in ink with a
  2.5px accent underline, a hairline under the row, 17px semibold, each at least 44 × 44. Week · Month and a list's shops.
- **Choice** `.choice`: a pill button or a label around a hidden checkbox/radio, at least 44px
  tall (day types, days of the week, a gift's status, an item's shop and "When").
- **Confirm** `label.confirm`: the checkbox that confirms a delete, in a 44px row.

## Planner navigation and lists (ADR-39, ADR-43, ADR-53, owner 2026-11-23, 2026-12-02)
Applies to Lists, Tasks, Notes, Gifts and any new Planner screen with an index and items.
- **Tabs:** see "Phone and tablet" above (five on phones, six on tablets).
- **Calendar (ADR-45, ADR-46):** the same plain-word switch, **Week · Month**; search is a plain
  icon beside the title. ‹ range › steps through, with **Today** only when away from it. Calendar
  events only, no day type tags; the month grid marks a day with up to three dots. No hour grid.
- **Library** always opens the collection index. Notes, Recipes and Gifts return via ‹ Library. Search
  covers recipe titles and ingredients, note titles and previews, people and gift titles. Up to three recently opened items
  appear on this device. Deleted entries are skipped.
- **Lists and Tasks open the list (ADR-44):** no index. The tab shows its first list; the title
  with a small caret opens the tab's lists (one card: tone icon, name, count, "Open first") and
  New list. ⋯ holds the list's own settings.
- **Index → page:** Notes and Gifts open on an index; a row opens its own page with a back
  link (accent text, no box).
- **Rows:** one card per group, one row per thing, hairlines between: tone icon, name, plain
  count, grey chevron. Section labels are small uppercase muted text above a card. Sections
  with nothing in them (Coming up) are left out, not shown empty.
- **Counts** are plain muted tabular numerals. No badges, no coloured counts.
- **Colour on icons only:** `.tone-N` colours the glyph, never the row or a container. Cards
  are the only raised surface.
- **Add lives in the list:** the first row of the items card (ADR-44; a gift person's Ideas too), an accent + and a borderless 17px
  input; Enter adds and keeps focus. No floating or sticky add bars, no round red buttons.
- **Actions** (+, ⋯, Back, "+ Person", "New note") are plain icons or accent text, no circle or
  border: `.plain` (accent), `.plain.menu` for ⋯ (muted, 26px glyph at page level). Every tap
  target is at least 44 px.
- **Nothing scrolls sideways.** No rows of pills; if there are many things, the index grows down.
- **Shops (ADR-41):** a list with shops shows **All · Shop · Shop** under the title, also a
  `.word-switch`; each shop has a tone dot, its only
  colour. A row's shop is muted text with the dot at its right end, dropped while that shop is
  picked. Items hidden by the pick are one quiet line under the card with Show / Hide. At most
  4 shops per list, one shop per item. Never on to-do lists.
- Secondary groups (Later, Ticked, a person's Given) are quiet muted text lines ("Ticked 7") that open
  in place: `details.fold`.

## On e-paper (verified on Tesserae 0.475.0, architecture §8 S8; in `tesserae/paint/routine.js`)
- Home (ADR-58) uses Outfit throughout. The sidebar is 470 px wide with two equal chip columns. Wind comes first, followed by rain and UV when present. The third chip starts at the left. The agenda uses day headings and square task markers.
- Icons: front layer `#000`, back layer flat `#AAAAAA` (grey step 10). Never `opacity`: the
  Floyd–Steinberg dither turns it into speckle. Outline at least 3 device px; below ~48 px use
  Phosphor bold for the outline with the duotone back layer.
- Fonts: the bootstrap caches them once per Tesserae (`POST /api/mcp/fonts`, pinned jsDelivr
  Fontsource URLs, `WALL_FONTS`) as `FH Fraunces` / `FH Outfit`, weight 400; Tesserae needs
  internet for that one fetch. `/sim` gets the same names from `src/lib/wall-fonts.css`. In wall CSS keep `font-weight: 400`
  and set weight with `font-variation-settings` (`'wght' 650, 'SOFT' 100, 'WONK' 1` for
  Fraunces; `fhSerif` / `fhSans` in the painter), and set `font-weight` too so the fallback
  (Atkinson) still gets bold. Home uses weight 400 for event names and heavier weights for times and headings.
- Wall greys: icon back layer `#aaa`, done icon `#999` on `#ddd`, rows `#eee`, rules `#ccc`.
  Every grey is a multiple of 17, so it lands flat.
- Check the outcome in `render_preview` and on the panel: grey 10/11 contrast, patch size when
  a duotone row toggles.

## Kid routines

The [picture grid](screenshots/kids-grid.png) at `/planner/kids` shares a row between
routine tabs and progress stars when space allows. Six steps fit in three columns on a landscape iPad
and [two in portrait](screenshots/ipad-kid-view.png).

`StepPicture.svelte` adds bubbles, a shirt heart and book details to the shared SVGs and
draws a smiling tooth. The celebration and finished banner show the everyday colour first
(e.g. Purple Plum). Berry belongs to purple and Rose to pink.
