---
paths:
  - "**/*.{ts,tsx,mts,mjs,css}"
---

# Project code

What only Mars Workbench's code follows. How code is written in any project is in `.claude/rules/common/code-style.md`, and where this project's code goes is in `.claude/rules/project/layers.md`.

## General

- **Next.js APIs outrun training data.** Before using a routing, caching, server-action or `next.config` API you haven't checked for this version, read its page in `node_modules/next/dist/docs/`, the docs of the installed version.
- Domain helpers live in `src/utils/`.
- **A type is declared once** (`npm run check:duplicate-types`, CI). Where its shape already exists, import it or derive it (`Pick`, `Omit`, `extends`) rather than write it out again.
  - Bad: `AddedTemplate` and `RemovedTemplate` declared as identical interfaces.
  - Good: `TemplateChange extends TemplateRef`.
- **Destructure** when two or more properties of the same object are used, instead of repeating `obj.a`, `obj.b`. A single one-off access can stay. For a nullish source, destructure from a fallback: `result ?? {entries: [], nextCursor: null}`.
  - Bad: `const feed = useDumpFeed(...); … feed.entries … feed.hasMore`.
  - Good: `const {entries, capture, hasMore} = useDumpFeed(...);`.
- **Names**: a function's name says what it looks up by too. `tx` (a Prisma transaction) is fine, and `t` is next-intl's alone.
  - Bad: `getPlanningPlan(userId, planId)`.
  - Good: `getPlanContextByPlanId(userId, planId)`.
- **LLM-facing error messages live in `src/utils/errorMessages.ts`**, one UPPER_SNAKE object per surface (`PLANNING_ERROR`, `MCP_ERROR`). A message with dynamic parts is a function of them: `PLANNING_ERROR.ACTIVE_PLAN_EXISTS(activePlan.id)`.

## JSX & components

- Modals split their header, body and footer into render functions (`renderHeader()`, `renderBody()`, `renderFooter()`). A render prop or option label longer than a couple of lines is a named function, not inlined at the call site.
- **A function passed to a prop that is empty or one line is written on the prop**, with no name above the return. One that several props in the same file use is the exception: it is defined once, and each prop takes it.
  - Bad: `const NOOP = () => {};` above the component, for the one `onClose={NOOP}`.
  - Good: `onClose={() => {}}`.
- Constants a whole feature shares go in the feature's `constants/` folder.
- Server Components are the default. Add `'use client'` only when interactivity requires it.

## Copy

**User-facing copy is the mockup's, and goes through `next-intl`.** The words come from the decided mockup, or from the Design Console once it's built. How they read is in `.claude/rules/common/principles.md › 3. Feedback`, 3.5 to 3.8.

- Strings live under a namespace in `src/i18n/en.json`. Client components read them with `useTranslations`; server components, actions and `generateMetadata` with `getTranslations`.
- Use ICU for plurals and interpolation, `Enums.*` keys for enum labels, and `t.rich` for inline markup. Decorative glyphs and emoji stay in the JSX.
- Never translated: LLM-facing text (`src/mcp/prompts/`, `src/utils/errorMessages.ts`) and internal `throw new Error(...)` messages.
- Bad: `export const TITLE = 'Create Weekly Plan';`.
- Good: `{"Plan": {"taskCount": "{count, plural, one {# task} other {# tasks}}"}}` read as `t('taskCount', {count})`.

## Styling

- Heroicons JSX imports for icons, not inline SVG. Brand marks and charts may draw their own SVG.
- Tailwind utility classes, no inline styles. `style` only carries dynamic values, such as a CSS variable or a computed width.
- Semantic daisyUI tokens, never hardcoded colours like `text-yellow-400`. What each channel means: `.claude/rules/project/design.md › Colour`.
- Themes and their variables: `.claude/rules/project/design.md › Themes`.

## Design Console

The Design Console shows built UI (`AGENTS.md › Where built UI shows`), and how it works is in `src/app/design/README.md`.

- **Production first, the console adapts.** Components are shaped by what production needs. A production component never carries a prop, branch or comment that only the console uses.
- Nothing is split or restructured so the console can show it. The console reaches a state the way a user would, or skips it.
  - Bad: `initialUndoToastTaskId` on `PrioritiesPage`.
  - Good: a scenario tab's `play` step clicking the real control.
- **Sync the console as the UI lands**: add or update the feature's scenario page and gallery entries, so the pinned states match production. A scenario that no longer matches production is a bug.

## Tooling

- Prettier owns formatting (`.prettierrc.json`; code only, so Markdown and `design/` are ignored). Don't hand-tune spacing or quotes against it.
- ESLint owns correctness (`eslint.config.mjs`). It enforces no `any`, no `console.log` (`console.error` and `console.warn` are allowed) and the server-only import boundary.
- In production code, `src/` outside the Design Console, ESLint also enforces:
  - named exports and `const` arrow components, Next.js convention files excepted;
  - one component per file;
  - no single-letter names.
