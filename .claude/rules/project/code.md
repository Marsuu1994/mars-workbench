---
paths:
  - "**/*.{ts,tsx,mts,mjs,css}"
---

# Project code

What only Mars Workbench's code follows. How code is written in any project is in `.claude/rules/common/code-style.md`, and where this project's code goes is in `.claude/rules/project/layers.md`.

## General

- Domain helpers live in `src/utils/`.
- **Duplicate types**: `npm run check:duplicate-types` (CI) finds them.
- **For a nullish source**, destructure from a fallback: `result ?? {entries: [], nextCursor: null}`.
- **Names**: `tx` (a Prisma transaction) is fine, and `t` is next-intl's alone.
- **LLM-facing error messages live in `src/utils/errorMessages.ts`**, one UPPER_SNAKE object per surface (`PLANNING_ERROR`, `MCP_ERROR`). A message with dynamic parts is a function of them: `PLANNING_ERROR.ACTIVE_PLAN_EXISTS(activePlan.id)`.

## JSX & components

- Modals split their header, body and footer into render functions (`renderHeader()`, `renderBody()`, `renderFooter()`). A render prop or option label longer than a couple of lines is a named function, not inlined at the call site.
- Constants a whole feature shares go in the feature's `constants/` folder.

## Copy

**User-facing copy goes through `next-intl`.**

- Strings live under a namespace in `src/i18n/en.json`. Client components read them with `useTranslations`; server components, actions and `generateMetadata` with `getTranslations`.
- Use ICU for plurals and interpolation, `Enums.*` keys for enum labels, and `t.rich` for inline markup. Decorative glyphs and emoji stay in the JSX.
- Never translated: LLM-facing text (`src/mcp/prompts/`, `src/utils/errorMessages.ts`) and internal `throw new Error(...)` messages.
- Bad: `export const TITLE = 'Create Weekly Plan';`.
- Good: `{"Plan": {"taskCount": "{count, plural, one {# task} other {# tasks}}"}}` read as `t('taskCount', {count})`.

## Styling

- **A long class list reads by purpose**: it goes through `cn` (`src/components/ui/cn.ts`), one group of classes a line, each with a comment saying what it does.
  - A value used in more than one place, or too long to read in a class name, becomes a theme variable or a utility in `globals.css` (`.claude/rules/project/design.md › FX utilities`).
- The icon package is Heroicons, imported as JSX.
- Colours, and what each channel means: `.claude/rules/project/design.md › Colour`.
- Themes and their variables: `.claude/rules/project/design.md › Themes`.

## Design Console

The Design Console shows built UI (`AGENTS.md › Where built UI shows`), and how it works is in `src/app/design/README.md`.

- **Production first, the console adapts.** Components are shaped by what production needs. A production component never carries a prop, branch or comment that only the console uses.
- Nothing is split or restructured so the console can show it. The console reaches a state the way a user would, or skips it.
  - Bad: `initialUndoToastTaskId` on `PrioritiesPage`.
  - Good: a scenario tab's `play` step clicking the real control.
- **Sync the console as the UI lands**: add or update the feature's scenario page and gallery entries, so the pinned states match production. A scenario that no longer matches production is a bug.

## Tooling

- Prettier formats code only, so it ignores Markdown and `design/`.
- ESLint enforces no `any`, no `console.log` (`console.error` and `console.warn` are allowed) and the server-only import boundary.
- In production code, `src/` outside the Design Console, ESLint also enforces:
  - named exports and `const` arrow components, Next.js convention files excepted;
  - one component per file;
  - no single-letter names.
