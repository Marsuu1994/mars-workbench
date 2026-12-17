# Design Language

Per-theme visual specs plus the shared skeleton they all hang on. Implemented in
`src/app/globals.css` (daisyUI theme blocks + the `fx-*` layer).

## Themes

| File | Theme (internal) | Display name | Status |
| --- | --- | --- | --- |
| [mars-dark.md](./mars-dark.md) | `mars-dark` | "Sora dark" | Shipped · default |
| [mars-light.md](./mars-light.md) | `mars-light` | "Sora light" | Shipped |
| [p5-dark.md](./p5-dark.md) | `p5-dark` | "P5 dark" | Shipped |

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

The table below is the utility API and its **HUD skin** (shared by `mars-dark` /
`mars-light`); [p5-dark.md](./p5-dark.md) specifies its own skin per utility. All
utilities derive colors from daisyUI tokens via `color-mix()`. A keyframe never
mixes one itself: Tailwind's fallback for `color-mix()` over a variable can't sit in
a keyframe, and the build ships the keyframe empty, so the utility mixes the colour
in a variable and the keyframe reads it (`npm run check:themes`). They live in
`@layer components` — any Tailwind utility can override their properties. Loops
animate opacity/transform only (composite-friendly); `prefers-reduced-motion`
disables them, and the board's motion and `fx-fade-in` with them, except `fx-fade-out`.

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

How a screen should feel, whatever the theme. An agent checks a design against
these before proposing it, and ranks its options by them. Each came from a call the
owner made on a real design — most from PR #109's backlog grouping and PR #115's
board — and an example's citation says where: `(#115 R14)` is round 14 of
`reviews/pr-115.md`, which quotes the owner and names the commit that drew it; a PR
from before the review log is cited by its number alone, `(#58)`; an example with
nothing to cite is left out. The product's core, in one line: **take resistance away, amplify feedback** —
the work still to do stays calm and small, the work done is celebrated loudly. Under
it runs one habit of craft: **one structure, reused** — what reads as the same thing
is built as the same thing (group 5). The principles fall into six groups; the items
in a group pull the same way.

### 1. Minimal — fewer elements, smaller changes, fewer steps

**1.1 Only the necessary elements, and one element per meaning.** If the dots, the
path or another mark already says something, no text, number or second component
says it again; if removing an element loses nothing, remove it. Bad: `Weekly × 3`
and `1/3` beside a habit's dots, `Step 4/9` beside a project's path (#109 R1, R6); a
Done pane whose day groups each carry a ring, redrawing the progress row above it
(#115 R14). Good: the dots and the path carry progress (#109 R6).

**1.2 When what exists works, change it the least.** Prefer a small change to the
current screen over a new layout, and the simplest behaviour over a clever one.
Bad: five new desktop layouts to fill the room a moved Done column left (#115
R11–14). Good: the product's Todo and Done columns, each gaining only a tag — This
week, Today (#115 R15, R25); a card pulled after the day is done simply reopens the
ring grey (#115 R19).

**1.3 The fewest actions, the least friction.** Every extra step is a reason to stop
using the app; ask first whether a step can go — this is Phase 2's direction. A move
becomes a tap on the card, and the board has no dragging at all. Bad: the old three
columns, a card walking Backlog → Todo → Doing → Done (#109 R11). Good: no Doing
column (#109 R11); a card is completed by tapping it, not by dragging it into Done
(#115 R7–8); a backlog card goes to the board with its `↑ Todo`, on both widths (#115
R14). The one exception: an action the user can't take back gets one confirming
state, in place — never an undo banner after it. Good: the tapped card's ✓ Complete
instead of a 5-second Undo snackbar (#115 R7–8).

### 2. Calm ahead — the work still to do never overwhelms

Calm is for what lies ahead — Todo, the backlog, the week's plan — and for the
screen at rest (#115 R23). People stall on the next step when they can see the hard
work waiting behind it, so the app keeps the user on now — what today asks — not on
everything still left to finish (#115 R32). The design is there to keep the user
going.

**2.1 Numbers serve motivation.** A big number overwhelms: small numbers are fine,
large ones discourage. A count stops at 8 and shows `8+` beyond it; the real number
stays in the accessible name (#109 R1, R11).

**2.2 A pile in plain sight is pressure.** What isn't for now stays folded away, and
no layer is added that could fill up with work nobody wants to do: plan by the week,
do by the day. Bad: the backlog always open beside Todo; a This week column between
today's cards and the backlog — a parking lot for what keeps getting put off (#115
R14). Good: the backlog folded to an edge (a pill on phones) and opened to plan (#115
R14).

**2.3 An empty list is a finish line.** When the planned work runs out, the screen says
it is done and offers what could come next without pushing it. Good: an emptied Todo
reads "All clear for the day", then "Everything you pulled for today is done" and "Pull
more from the backlog or call it a day" — both choices weighed the same (#115 R25;
the words #122).

### 3. Feedback — sized to the moment, in motion and in words

Feedback fits the moment it answers. Finishing is where the product gets loud: strong,
varied feedback borrowed from games — Balatro is the reference (#115 R23). Loud is for
that moment, not for what stays on screen: a done card at rest is quiet (6.1). The
words follow the same rule: they cheer a win, stay quiet as the day winds down, and
never claim more than the screen knows (3.5–3.8).

**3.1 Feedback is strong.** Completing is rewarded with motion, colour and particles
the user can feel. Good: the card lifts, wobbles and is tossed into today's ring (#115
R23–24).

**3.2 Variety keeps it fresh.** Several animations, picked at random and never the same
twice in a row, so the reward doesn't wear out; more kinds join over time. Good: four
Balatro-style juices before the toss — a wobble, a foil shine, a chip burst with `+1`,
a flip (#115 R23–24).

**3.3 Bigger wins, bigger feedback.** Every card gets its juice and its toss; closing
the day's plan gets the big one. Good: a card's toss, then the ring's spin and sparks
when the plan is done (#115 R2, R5).

**3.4 Feedback lands somewhere.** The reward shows where the work went. Good: the card
flies into today's ring on both widths, and the ring grows as it lands (#115 R23–24).

**3.5 Words match the moment.** A title cheers where the user has just won something,
and stays quiet where the day is winding down. Good: an emptied backlog reads
"Everything's on deck!"; an emptied Todo, mostly seen in the evening, reads "All clear
for the day", with no exclamation mark (#122).

**3.6 Words say only what the screen knows.** A line states what the data behind it
shows, in every case the screen can be in. When a design's copy, or wording the owner
asks for, claims more than the data knows, the agent says so and asks the owner before
using it. Bad: "This week's plan is done" on an emptied backlog, which only knows that
everything was pulled, while Todo may still hold the week. Good: "This week's plan is
all on the board"; Todo's "All clear for the day" shows only once something was done
today (#122).

**3.7 A description is whole sentences, without punctuation.** It states the fact,
then the next step, each a whole sentence starting on its own line (a long one may
wrap), with no commas or full stops unless one is truly needed; an exclamation mark stays where it carries strong
feeling. Bad: "Pull more from the backlog, or call it a day." Good: "This week's plan
is all on the board" / "Adjust your plan to add more or call it a week" (#122).

**3.8 Sentence case.** User-facing copy is sentence case; Title Case is for headers
only (page and section titles, nav labels). The same action keeps its casing across
states. Bad: "Sign Out" whose confirm reads "Sign out?". Good: "Sign out" / "Sign
out?" / "Create task", with headers like "Settings" keeping theirs.

### 4. Hierarchy — the important at a glance

**4.1 Order by importance.** What matters most is seen at a glance; what's secondary
folds away, sits behind a tap or comes last. Phones run from most to least important
top to bottom, desktops left to right, in the same order (#115 R12). Good: the ring
row and Todo first; a day's done list behind its ring (#115 R6, R12).

**4.2 Small visual details carry state; words don't explain it.** Good: the thin pile
under a backlog card says more wait behind it (#109 R5, R11); a Done card dims and
strikes through, so it reads settled (#109 R11).

**4.3 Don't crowd when there is room.** Where space is free, elements sit apart —
at opposite corners if need be; apart from text itself, nothing should feel
cramped. Bad: `+N more` and `↑ Todo` squeezed into one row with space left below
(#109 R11). Good: `+N more` top right, `↑ Todo` bottom right (#109 R1, R11).

**4.4 A layout holds when things fold.** Whatever can collapse, the screen still
reads well collapsed. Bad: the backlog and Done folded into one edge strip, leaving a
lone Todo column across the screen; two folded drawers side by side (#115 R14). Good:
Todo and Done as two columns, the backlog folded to an edge (#115 R14).

### 5. Consistent — one structure, reused by the eye and by the code

Consistency pays twice: parts that share one structure read calm, and the same
structure is built once — one component with slots, not a variant for each place.
When a design seems to need a second version of something, first ask whether it is
a slot of the first (#109 R11; #115 R29).

**5.1 One component, many places: a place fills slots, never reshapes the skeleton.**
Things of one kind keep one skeleton wherever they sit, and each slot keeps one job
everywhere. A card is a kind line, a title, a description, the signal bottom left
and the action bottom right: Todo puts the ✓ circle in the action, Backlog puts
`↑ Todo` there and `+N more` top right, Done leaves the action empty and dims. A
desktop column is a title with a tag beside its count: Todo · Today, Done · This week
(#115 R15, R25). Bad: three card faces — the board's, the phone's mini card, the
backlog sheet's — each laid out its own way (#115 R28); a project's `3 left this
week ⌄` in an outlined pill where a habit's count is plain text (#109 R3). Good: one card across Todo, Done
and Backlog, the quadrant inside the kind line — `ONE-OFF | DO FIRST` (#115 R28–29;
the mockup's tab K · Card).

**5.2 One journey on both widths; desktop may add, never subtract.** Everything a
phone can do, desktop does the same way, on the same card — one face on both widths;
desktop's extra room may add a view or a gesture of its own. Good: tap twice to
complete and `↑ Todo` on backlog cards on both widths (#115 R14, #139); desktop's Done column, where phones open a day's list from its ring (#115 R10,
R14).

**5.3 Kinds differ by colour and mark, never by layout.** Habit green, project-step
purple, one-off blue — the same on card edges, rings and sparks (#115 R2) — and a
habit's dots against a step's segmented path; the layout stays the card's. Told apart
by people with colour-vision deficiency too (tracker: one-off blue and step purple are
too close). Bad: a backlog habit card without the description its project neighbours
have (#109 R11).

### 6. Honest controls — controls look like controls, statuses don't, feedback stays small

**6.1 Status marks must not look like controls.** A state the user can't change by
clicking it is never drawn as a control shape — no hollow or filled circles or
squares that read as a radio or checkbox. Show it with what the element already
has: a tint, a border, a pill, muted text, an inline ✓ glyph beside text. Bad:
every project step row led by a circle that fills when the step is on this week —
it looks clickable and only repeats the pill (#58); a filled ✓ circle on a done card
(#115 R16). Good: this week's row is tinted with a "This week · todo" pill; a done
row reads muted with "✓ Mon, Oct 5" on the right (#58).

**6.2 Controls look tappable, and their feedback stays small.** This is a control's
own feedback — hover and press; the loud feedback belongs to wins (3.1–3.4). Hover is the least it
can be; press and selection carry the weight; hover never changes how a selected
element looks. Bad: a whole cell lighting up and lifting on hover; hover dimming a
selected day's glow (#115 R14). Good: a day cell — hover an underline, press a slight
shrink, selected a bright frame and an inner glow (#115 R6, R14–15).

**6.3 Interacting never changes size.** The layout holds still: a win's animation may
scale a card with a transform for a moment, but nothing around it moves until the card
has gone. Bad: a card that grows taller when selected (#115 R8). Good: the selected
card keeps its size and gains a confirm frame (#115 R8); rings keep one size on every
phone width (#115 R2).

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
