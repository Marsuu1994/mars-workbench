# Design Language

Per-theme visual specs plus the shared skeleton they all hang on. Implemented in
`src/app/globals.css` (daisyUI theme blocks + the `fx-*` layer).

## Themes

| File | Theme (internal) | Display name | Status |
| --- | --- | --- | --- |
| `design/design-language/mars-dark.md` | `mars-dark` | "Sora dark" | Shipped · default |
| `design/design-language/mars-light.md` | `mars-light` | "Sora light" | Shipped |
| `design/design-language/p5-dark.md` | `p5-dark` | "P5 dark" | Shipped |

Display names are UI labels (i18n) — internal theme names are stable and never
renamed. New-user default is `mars-dark`; theme is an explicit user choice
(cookie-persisted — see `design/specs/auth.md`, Theme Change Flow).

## Architecture: one skeleton, N skins

A theme is a **skin over a shared skeleton**, never a fork of components:

- **daisyUI semantic tokens** (`--color-primary`, `text-warning`, `border-l-error`, …)
  carry all color; components only ever reference semantics.
- **Channel semantics are theme-invariant**: primary = action/brand · secondary =
  project steps · accent = targeting/drop zones · info = one-offs/datalink/Todo ·
  success = go/done/habits · warning = stars/caution · error = abort/urgent. The three
  kinds of work each own one colour (habit success, project step secondary, one-off
  info) that never changes on a card; sizes are neutral. A theme may change *what
  color* a channel is, never *what it means*.
- **Ink on gradient fills** — the brand tiles, the "New" badge and the avatars —
  is `--fx-on-gradient` (`text-on-gradient` / `stroke-on-gradient`), white in every
  theme today; a solid daisyUI fill takes its own `*-content` token instead.
- **`fx-*` utility class names are the API** — usage sites never change per theme.
  Their looks come from per-theme `--fx-*` variable blocks (`[data-theme='…']`),
  plus theme-gated skin rules where geometry differs (see p5-dark).
- Radius tokens are per-theme: `--radius-selector/field/box` in the daisyUI blocks,
  `--radius-card` in each theme's variable block (registered once in `@theme` so the
  `rounded-card` utility exists).
- **One variable contract**: every theme declares the same custom properties — its
  daisyUI block plus its `[data-theme='…']` block in `globals.css`, in the same section
  order (star chart · art · blooms · bracket · panels · edges · shadows · glows ·
  surface & depth · ink on gradients · geometry). A new variable lands in every theme
  in the same change. Variables are named by role, not by one theme's palette
  (`--fx-field`, `--fx-depth`, `--fx-card-bg`, `--radius-card`); a theme with no use
  for one still declares its equivalent. `npm run check:themes` enforces it in CI, and
  a theme added to `THEMES` is held to it automatically. Bad: `--fx-blood-red` declared
  by p5-dark alone. Good: `--fx-depth` in every theme, p5's value being its blood red.
- **One theme scope per page**: the theme lives only on `<html data-theme>`. The server
  renders it from the cookie, and the settings sheet and the Design Console re-stamp
  it; nothing nests a `data-theme`. A theme-gated skin rule, like
  `[data-theme='p5-dark'] .fx-card` or p5-dark's geometry fork, matches through any
  ancestor, so a nested scope would leak it into another theme. Bad:
  `<div data-theme="mars-light">` around a preview. Good:
  `document.documentElement.setAttribute('data-theme', next)`.

## FX utility layer — API + Mission Control HUD skin

The table below is the utility API and its **HUD skin** (shared by `mars-dark` / `mars-light`); `design/design-language/p5-dark.md` specifies its own skin per utility.

- All utilities derive colors from daisyUI tokens via `color-mix()`.
- A keyframe never mixes a color itself (`npm run check:themes`). Tailwind's fallback for `color-mix()` over a variable can't sit in a keyframe, and the build ships the keyframe empty. So the utility mixes the color in a variable, and the keyframe reads it.
- They live in `@layer components`, so any Tailwind utility can override their properties.
- Loops animate opacity/transform only (composite-friendly). `prefers-reduced-motion` disables them, and the board's motion and `fx-fade-in` with them, except `fx-fade-out`.

| Utility | Use | Where it's applied |
| --- | --- | --- |
| `fx-shell-bg` | The cosmic sky, three strata painted once on a non-scrolling wrapper: (1) 4-corner horizon blooms; (2) `--fx-art`, a per-theme inline-SVG nebula painting — corner wisps (blurred ellipses), filament threads, beaded bezier curves, glowing anchor stars; (3) a star chart of four star "magnitudes" tiled at mutually-prime sizes (233×187 → 389×331, so the scatter never visibly repeats) plus a rare cross-glint twinkle. ⚠ `--fx-art` colors are baked into the SVG data-URIs (not token-derived) — re-tint both URIs by hand when the palette changes | `AppShell`, `/design` gallery |
| `fx-chrome` / `fx-chrome-glass` | Chrome slab (always solid) / chrome that may blur. The dock stays solid — it floats over a scrolling board, where backdrop blur re-filters every frame; the sidebar's backdrop is static, so glass is cheap there | dock (solid), sidebar (glass) |
| `fx-panel` / `fx-panel-solid` | Console panel (glass / no-blur). Glass is for stationary chrome only — never in scroll containers | modals |
| `fx-corners` | Targeting-reticle corner brackets (inset 2px to clear the radius) | task modal, gallery specimens |
| `fx-card` / `fx-card-lift` | Card edge-light + hover lift (shadow only — the kind edge always wins); lift = drag state class swap | `TodoCard`, `DoneCard`, backlog cards; the lift on a dragged project step |
| `fx-card-selected` | A selected card's confirming frame, on an `fx-card`: a success border on the three sides the kind edge leaves, and a success glow inside and around the card; a hover doesn't replace it | `TodoCard` |
| `fx-pile-sheet` | One thin sheet of a backlog card's pile: a soft drop shadow; its fill and border come from `--fx-pile`, `--fx-pile-far` and `--fx-pile-border` | backlog group pile |
| `fx-tucked` | Marks a strip that hangs under a card with no top edge of its own; no look in the HUD skin, a hook for p5-dark's | a project's backlog queue |
| `fx-kind-edge` + `fx-k-{success,secondary,info}` | A card's 3px left border in its kind's colour. Unlayered, so it beats the card's own Tailwind border utilities | task cards (via `TASK_KIND_STYLE`) |
| `fx-pip` | One round mark of a card's progress signal; colour and size come from utilities | habit week dots |
| `fx-glow` / `fx-glow-accent` | Powered-up CTA halo | primary CTAs, sidebar logo |
| `fx-chip` | Console chip from `currentColor` (border 28% / fill 10% / inset highlight) — pair with any `text-*` token | `SizeChip`, date pill |
| `fx-label` (+`-bright`) | 11px mono uppercase 0.14em micro-label | column headers, quadrant titles, stat labels, "Workspace" |
| `fx-num` | Mono tabular numerals | points, counts, %, dates, card kind lines |
| `fx-led` (+`fx-led-pulse`) | Status LED dot from `currentColor` | column status, quadrant headers |
| `fx-rule` / `fx-hairline-top` | Luminous gradient hairlines (single / multi-hue top edge) | dock top edge |
| `fx-glow-pulse` | Breathing brand halo — pre-composited shadow on a pseudo-element, opacity-only loop | login `BrandIcon` |
| `fx-text-gradient` | Cyan→violet headline gradient. Restraint rule: first word only | gallery title, login "Mars" |
| `fx-boot-in` | 420ms mount animation (rise + scale + fade) | modals, `FinishBox` |
| `fx-finish-box` | Marks a finish box, the dashed box where a finished list used to be; no look in the HUD skin, a hook for p5-dark's | `FinishBox` |
| `fx-juice-wobble` / `fx-juice-shine` / `fx-juice-burst` / `fx-juice-flip` | The four juices a card plays where it stands when ✓ Complete is pressed, one picked at random and never the same twice in a row (wobble 360ms, a light sweep 420ms, a squash and pop 340ms, a flip 440ms); each ends in the lift pose `fx-toss` starts from | the completion copy of a Todo card (`completionMotion`) |
| `fx-juice-chip` / `fx-juice-plus` | The burst juice's particles: twelve chips thrown out in the kind's colour and gold (`--fx-chip-color`, `--fx-chip-x/y`, `--fx-chip-turn`), and a rising **+1** | burst juice |
| `fx-toss` | 300ms flight of the completion copy along an arc into today's ring (`--fx-toss-x/y` the landing offset, `--fx-toss-cy` the arc's height); the easing is baked into the keyframes | completion copy |
| `fx-slide` | 240ms slide up of the cards that were below a tossed one, from `--fx-slide-from` | Todo cards |
| `fx-fade-out` | 150ms fade of a completed card under reduced motion, in place of the juice and toss — the one board motion kept in the reduced-motion list on purpose | Todo cards |
| `fx-fade-in` | 150ms fade in of something small appearing where it will rest; under reduced motion it appears at once | the Design Console demo player's corner button |
| `fx-ring-grow` | 500ms transition of a ring's arcs to their new lengths | `DayRingGraphic` |
| `fx-ring-tick` | Today's cell gives one small jump when a card is finished | today's `DayCell` |
| `fx-ring-close` (+ `fx-ring-svg`, `fx-ring-check`, `fx-ring-spark`) | Today's ring closing: the ring turns once (700ms), its ✓ draws itself, and sparks fly out in the shares of the day's done kinds (`--fx-spark-angle`, `--fx-spark-color`); sparks are invisible outside it | today's `DayCell`, `DayRingGraphic` |
| `fx-done-in` | 900ms on a card landing at the top of Done, once: it starts fully lit inside a success frame and glow (`--fx-done-in-glow`), and dims into Done's look | `DoneCard` |
| `fx-arm` (+ `fx-arm-mark`, `fx-arm-word`) | A selected Todo card's round mark grows into the filled ✓ (150ms transition) and **Complete** comes in beside it | `TodoCardAction` |
| `fx-press` | Shrinks a pressable surface a little while it's held (`--fx-press-scale`, 0.985 by default) | Todo cards, day cells, the demo player's corner button |
| `fx-countdown` | Clock bar draining over `--fx-countdown-ms`; its `animationend` is the dismissal. Holds while its host is hovered and inside `data-time="frozen"` (scenario frames, gallery specimens); deliberately kept out of the reduced-motion list | `Toast` |
| `fx-nav-rail` | Luminous active-nav left rail | sidebar active item |
| `fx-quadrant` + `fx-q-{error,primary,warning,neutral}` + `fx-q-{tl,tr,bl,br}` | Per-quadrant corner bloom keyed to semantic hue | priority matrix |
| `fx-grid-flow` | Login-only grid crawl (transform loop; host extends 64px above viewport) | login grid layer |

## Typography (shared voices)

- **Geist Sans** — humans: 400 body · 500 interactive · 600 titles
  (`tracking -0.01em`) · 700 page h1 / hero %.
- **Geist Mono** — telemetry, via `fx-label` / `fx-num` / `fx-chip`: anything
  measured. Decorative glyphs (`·`, `↩`, `★`) stay in JSX per the i18n rule.
- p5-dark adds a third, theme-scoped **display voice** (Anton) — see its spec.

## Principles

The owner's Principles, which every design is judged by, are in `design/design-language/principles.md`. The file is shared with the other projects (`AGENTS.md › Shared harness`).

## Motion (shared baseline)

One easing: `cubic-bezier(0.2, 0, 0, 1)` ("console snap"). HUD timings: 150ms
micro (hover lift, glow ramp, press, a card's selection) · 240ms structural · 420ms
`fx-boot-in`. The board's finishing moment keeps a few timings off these tokens,
each decided by the owner: the juices and the toss (300–440ms), the ring's 500ms
arcs and 700ms close, and `fx-done-in`'s 900ms glow. Ambient loops are rare and
slow: the LED pulse, 2.4s. Drag lift
is a class swap, never a transition. Backgrounds never move (except the login
crawl). Theme specs may compress timings (p5-dark does) but never break the
opacity/transform-only rule or the `prefers-reduced-motion` opt-out.

## Contrast method & bars

Every palette value stays in the sRGB gamut, and contrast is measured as numbers
(OKLCH → linear sRGB → relative luminance → contrast ratio), never judged by eye.
Bars: every signal color body-text grade (≥ 4.5:1) on its bases; X/X-content pairs
AAA (≥ 7:1) unless a theme documents a deliberate deviation (see p5-dark's reds).
Each theme file carries the table measured when its palette was set. No script for
it lives in the repository, so a palette change re-measures by hand and updates
the table.

## Sync points

Changing any theme's base colors requires touching, in lockstep:
`src/app/globals.css` (theme block — for the mars themes also the baked
`--fx-art` SVG data-URIs), `public/manifest.json` (`background_color` /
`theme_color` follow the **default** theme, mars-dark), `src/app/layout.tsx`
(`viewport.themeColor`), and the theme file here (re-measure the contrast,
update the table). Verification surface: the `/design` gallery (Tokens & FX tab)
and the scenario pages.
