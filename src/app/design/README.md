# Design Console

`/design` documents implemented UI with the real components: a gallery tabbed by layer, and scenario pages by feature. This file is how the console works. Where it shows is in `AGENTS.md › Where built UI shows`, and the rules for its tabs and demos are in `.claude/rules/project/design-console.md`.

- **The gallery's layers**: Tokens & FX · UI · Application · Domain.
- **The scenario pages** (`/design/scenarios/<feature>/`) render each screen with pinned fixture states.
- **Two cards** under the gallery's header lead to the scenario pages and to the Demos page (`/design/demo`). What the cards and the Demos page do is specified in `design/specs/design-console.md`.

## Access

`/design`, its scenario pages and the Demos page, with its videos and posters, are public in every build — `npm run dev`, Vercel previews and production — so anyone can open them without signing in, and agents and the owner can browse, screenshot and debug UI straight away. The console renders fixtures only and never reads Supabase or the database, so it boots without the local Supabase stack running — a machine without `.env.local` (a cloud agent's container) only needs the local defaults:

```bash
npm run setup -- --no-db && npm run dev
```

## Frames

- **Frame modes**: a screen-level tab is as tall as a typical browser window (800px), whatever the console's own window is, and anything taller scrolls the console page, never the frame:
  - `screen` (the default): an app page that scrolls inside itself (the board's columns, the Projects panes). The frame is exactly 800px tall, so the page lays out as a user sees it.
  - `page`: a page that scrolls as a whole (login, OAuth consent). The frame is at least 800px tall and grows with the content.
  - `fit`: everything standalone (empty states, sheets, inline modal panels), at its content's height plus padding; add `overlay` for a dimmed modal backdrop.
- **Live-feel, no side effects**: frames wrap their content in an `InteractionShield`. Hover and scroll stay live; clicks, submits and drag-starts are swallowed, so wired handlers can never fire against fixture ids.
- **Modals render inline** through their extracted `*Panel` / `*Content` components — the live `OverlayShell` top-layer dialog would escape the frame's clipping.
- **Page contexts come from the console**: a specimen of a component that reads its page's context (`ProjectStep` reads `ProjectsPageContext`) renders inside that context with inert handlers (`inertProjectsPageContext`); a scenario renders the page itself, which provides it.
- **Time freezes at the frame**: `data-time="frozen"` holds `fx-countdown` clocks, so a pinned toast neither drains nor dismisses itself.

## Demos

The Demos page (`/design/demo`) shows short videos of Mars Workbench in real use, recorded in the `mars-video` repository. A demo isn't a fixture and renders no component, so it is in neither the gallery's tabs nor the scenarios. Each demo has two cuts: the desktop cut (16:10, a laptop and a phone) for windows 768 px and wider, and the mobile cut (4:5, the phone alone) below.
