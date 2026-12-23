# Design Console

`/design` documents implemented UI with the real components: a gallery tabbed by layer, and scenario pages by feature. This file is how the console works. The rules for using it are in `AGENTS.md › Where built UI shows` and `.claude/rules/project-code.md › Design Console`.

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

## Tabs

- **One tab, one state**: each scenario tab pins exactly one fixture or state of the rendered component (the settings overlay at rest vs with its sign-out confirm triggered) — never several states composed into one tab. Breakpoints are not states: mobile and desktop render the same component, so they share a tab.
- **Reach a state the way a user would**: a tab's `play` steps click the real control through the shield (gallery specimens wrap in `<Play>`). A state that needs a side effect is composed from genuine pieces — the matrix's Done-toast tabs pair post-completion fixtures with the shared `MatrixUndoToast`. Good: `play: [{click: {within: matrixCard(id), label: 'Priorities.sendLabel'}}]`.
- **Every tab is smoke-tested**: the e2e suite clicks through each scenario and gallery tab and fails on a console error or a failed `play` step (printed under the frame as a `role="alert"`), so a broken tab shows in CI rather than in someone's browser.
- **Skip what a tab can't reach**: production code is never reshaped for a specimen. Bad: a slot-only frame or a view-model type introduced so a gallery specimen can render a piece in isolation. Good: the Projects scenario selects a project by leading the fixture list with it (the page picks the first active one), and drops the mobile detail tab because `?project=` is URL state a tab can't pin. A pending async transition can't be pinned either: a play click into an action that never settles holds every later transition with it — Next's navigation included — so the page's links freeze until a reload; the OAuth consent scenario shows no Allowing tab for this.

## Demos

The Demos page (`/design/demo`) shows short videos of Mars Workbench in real use, recorded in the `mars-video` repository. A demo isn't a fixture and renders no component, so it is in neither the gallery's tabs nor the scenarios. Each demo has two cuts: the desktop cut (16:10, a laptop and a phone) for windows 768 px and wider, and the mobile cut (4:5, the phone alone) below.

Adding a demo takes three steps:

1. Copy the files: the release's two MP4 cuts and a poster for each into `public/demos/<slug>/`, as `desktop.mp4`, `mobile.mp4`, `desktop-poster.webp` and `mobile-poster.webp`. `src/proxy.ts` lets MP4 and WebP files through signed out.
2. Pick the poster frame: a still from the demo, one per cut, that shows what it is about before it plays (the first demo's is where the plan lands on the board).
3. Add one entry at the top of `DEMOS` in `demo/constants.ts`, newest first: its slug (its `?demo=` name), title, two-line description, length in seconds, caption, and each cut's files and screen-reader name, with the release it comes from in a comment. With two or more demos, the page shows a tab per demo.
