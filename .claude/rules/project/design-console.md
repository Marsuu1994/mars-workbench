---
paths:
  - "src/app/design/**"
---

# Project Design Console

How the Design Console's tabs and demos are made. How the console works is in `src/app/design/README.md`, and what production components owe it is in `.claude/rules/project/code.md › Design Console`.

## Tabs

- **One tab, one state**: each scenario tab pins exactly one fixture or state of the rendered component, never several states composed into one tab. The settings overlay at rest is one tab, and with its sign-out confirm triggered another.
- **Breakpoints are not states**: mobile and desktop render the same component, so they share a tab.
- **Every tab is smoke-tested**, so a broken tab shows in CI rather than in someone's browser. The e2e suite clicks through each scenario and gallery tab. It fails on a console error or a failed `play` step, which the frame prints under itself as a `role="alert"`.

### Reaching a state

- **Reach a state the way a user would**: a tab's `play` steps click the real control through the shield (gallery specimens wrap in `<Play>`).
  - Good: `play: [{click: {within: matrixCard(id), label: 'Priorities.sendLabel'}}]`.
- **A state that needs a side effect** is composed from genuine pieces. The matrix's Done-toast tabs pair post-completion fixtures with the shared `MatrixUndoToast`.
- **Skip what a tab can't reach**: production code is never reshaped for a specimen.
  - Bad: a slot-only frame or a view-model type introduced so a gallery specimen can render a piece in isolation.
  - Good: the Projects scenario selects a project by leading the fixture list with it, as the page picks the first active one. It drops the mobile detail tab, because `?project=` is URL state a tab can't pin.
- **A pending async transition can't be pinned either.** A play click into an action that never settles holds every later transition with it, Next's navigation included, so the page's links freeze until a reload. The OAuth consent scenario shows no Allowing tab for this.

## Adding a demo

1. Copy the files into `public/demos/<slug>/`: the release's two MP4 cuts and a poster for each, as `desktop.mp4`, `mobile.mp4`, `desktop-poster.webp` and `mobile-poster.webp`. `src/proxy.ts` lets MP4 and WebP files through signed out.
2. Pick the poster frame, one per cut: a still from the demo that shows what it is about before it plays. The first demo's is where the plan lands on the board.
3. Add one entry at the top of `DEMOS` in `src/app/design/demo/constants.ts`, newest first, with the release it comes from in a comment. With two or more demos, the page shows a tab per demo. The entry holds:
   - its slug, which is its `?demo=` name;
   - its title and two-line description;
   - its length in seconds and its caption;
   - each cut's files and screen-reader name.
