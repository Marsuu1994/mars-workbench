---
paths:
  - "src/**/*.{tsx,css}"
  - "design/mockup/**"
  - "design/design-language/**"
  - "public/manifest.json"
---

# Project design

What only Mars Workbench's design follows: colour, themes, type, motion and how a mockup is laid out.

- How themes and widths work in any project: `.claude/rules/common/design.md`.
- What every design is judged by: `.claude/rules/common/principles.md`.
- The themes and the table of `fx-*` utilities: `design/design-language/README.md`. Each theme's palette is in its own doc beside it.

## Colour

- **daisyUI semantic tokens carry all colour**: `--color-primary`, `text-warning`, `border-l-error`.
- **What a channel means never changes with the theme.** A theme may change what colour a channel is, never what it means:
  - primary: action and brand;
  - secondary: project steps;
  - accent: targeting and drop zones;
  - info: one-offs, datalink and Todo;
  - success: go, done and habits;
  - warning: stars and caution;
  - error: abort and urgent.
- **The three kinds of work each own one colour**, which never changes on a card: habit success, project step secondary, one-off info. Sizes are neutral.
- **Ink on gradient fills** (the brand tiles, the "New" badge and the avatars) is `--fx-on-gradient` (`text-on-gradient`, `stroke-on-gradient`), white in every theme today. A solid daisyUI fill takes its own `*-content` token instead.

## Themes

A theme is a skin over a shared skeleton, never a fork of components.

- **`fx-*` utility class names are the API**: usage sites never change per theme. Their looks come from per-theme `--fx-*` variable blocks (`[data-theme='…']`), plus theme-gated skin rules where geometry differs (`design/design-language/p5-dark.md`).
- **Radius tokens are per theme**: `--radius-selector`, `--radius-field` and `--radius-box` in the daisyUI blocks, `--radius-card` in each theme's variable block. `--radius-card` is registered once in `@theme`, so the `rounded-card` utility exists.
- **Internal theme names are stable and never renamed.** Display names are UI labels (i18n).

### One variable contract

The properties every theme declares (`.claude/rules/common/design.md › Colour and themes`) are its daisyUI block plus its `[data-theme='…']` block in `globals.css`. `npm run check:themes` holds a theme added to `THEMES` to them automatically.

- The sections come in the same order: star chart, art, blooms, bracket, panels, edges, shadows, glows, surface and depth, ink on gradients, geometry.
- A theme with no use for a variable still declares its equivalent.
- Bad: `--fx-blood-red` declared by p5-dark alone.
- Good: `--fx-depth` in every theme, p5's value being its blood red.

### One theme scope per page

The server renders `<html data-theme>` from the cookie, and the settings sheet and the Design Console re-stamp it. A theme-gated skin rule, like `[data-theme='p5-dark'] .fx-card`, matches through any ancestor, so a nested `data-theme` would leak it into another theme.

- Bad: `<div data-theme="mars-light">` around a preview.
- Good: `document.documentElement.setAttribute('data-theme', next)`.

## FX utilities

- All utilities derive colours from daisyUI tokens via `color-mix()`.
- **A keyframe never mixes a colour itself** (`npm run check:themes`). Tailwind's fallback for `color-mix()` over a variable can't sit in a keyframe, and the build ships the keyframe empty. So the utility mixes the colour in a variable, and the keyframe reads it.
- The utilities live in `@layer components`, so any Tailwind utility can override their properties.
- A new or changed utility updates its row in `design/design-language/README.md › FX utility layer`.

## Type

- **Geist Sans** is for humans: 400 body, 500 interactive, 600 titles (`tracking -0.01em`), 700 page h1 and hero %.
- **Geist Mono** is for telemetry, anything measured, through `fx-label`, `fx-num` and `fx-chip`.
- p5-dark adds a third display voice, Anton, for its theme alone (`design/design-language/p5-dark.md › Typography`).

## Motion

- **One easing**: `cubic-bezier(0.2, 0, 0, 1)` ("console snap").
- **HUD timings**:
  - 150ms micro: hover lift, glow ramp, press, a card's selection;
  - 240ms structural;
  - 420ms `fx-boot-in`.
- **The board's finishing moment** keeps a few timings off these, each decided by the owner:
  - 300–440ms: the juices and the toss;
  - 500ms and 700ms: the ring's arcs, and its close;
  - 900ms: `fx-done-in`'s glow.
- **Ambient loops are rare and slow**: the LED pulse, 2.4s.
- **Drag lift** is a class swap, never a transition.
- **Backgrounds never move**, except the login crawl.
- **Loops animate opacity and transform only**, so they are cheap to composite.
- **Under reduced motion** the loops, the board's motion and `fx-fade-in` are off. What stays: `fx-fade-out`, a control's colour change on hover, and `fx-countdown`, so a toast still closes on its own.
- **A theme's doc** may compress timings, as p5-dark does. It never breaks the opacity and transform rule or the `prefers-reduced-motion` opt-out.

## Contrast

- Every palette value stays in the sRGB gamut.
- Contrast is measured as numbers: OKLCH, to linear sRGB, to relative luminance, to contrast ratio.
- Every signal colour is body-text grade (≥ 4.5:1) on its bases.
- X/X-content pairs are AAA (≥ 7:1), unless a theme documents a deliberate deviation, such as p5-dark's reds.
- Each theme's doc carries its contrast table. No script for it lives in the repository, so the session measures by hand.

## What a colour change updates

A change to any theme's base colours updates these together:

- `src/app/globals.css`: the theme block, and for the mars themes the baked `--fx-art` SVG data-URIs too;
- `public/manifest.json`: `background_color` and `theme_color` follow the default theme, mars-dark;
- `src/app/layout.tsx`: `viewport.themeColor`;
- the theme's doc in `design/design-language/`: its contrast table.

The change is checked on the `/design` gallery's Tokens & FX tab and the scenario pages.

## Mockups

This section says how two of a mockup's tabs are laid out (`.claude/rules/common/mockups.md › The four tabs`). The 设计 tab comes first:

- **A design with one part** is one page.
- **A design with several parts** has a second row of tabs. Each part has a tab, such as Entry or Layout, and the last tab, Final, puts them together.
- Once there is a Final, the 设计 tab opens on it, so the first screen shows the whole design.

### The 大纲 tab

In this project, the 大纲 groups its items by what happens to them. This shape replaces "then each area's items, one line each" in `.claude/rules/common/mockups.md › The four tabs`. The rest of that section still holds.

- **新加的**: the items the design adds, numbered 新 1, 新 2 and on.
- **改原来的**: the spec items the design changes, numbered 改 1, 改 2 and on, each with its spec ID.
  - 原来 quotes the item from the spec word for word, and marks the parts that change.
  - 改成, below it, says what the item becomes. An item with a sub-list shows the sub-ID of each bullet (`.claude/rules/common/specs.md › Items and IDs › Sub-IDs`).
- **不用改**: a short list of the built items that already cover the new behaviour.
- When a skill or a rule counts the outline's lines, each numbered item is one line.

## Fewer actions

The board follows `.claude/rules/common/principles.md › 1. Minimal`, 1.3, by having no dragging (`design/specs/board.md › CARD-12`).
