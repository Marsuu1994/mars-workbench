---
paths:
  - "**/*.{ts,tsx,mts,mjs,css}"
---

# Code style

How code is written in any project. What only this project's code follows is in `.claude/rules/project/code.md`.

## General

- **DRY — one definition per piece of logic, markup or type.**
  - Markup that repeats with only data or colour differences becomes one parameterized sub-component.
  - A colour difference comes from a `Record<Key, string>` of literal Tailwind classes, never a class built from a variable (`` `bg-${accent}` ``), so Tailwind can see every class.
  - Identical type shapes collapse to one, and shapes sharing a core extend a base.
- Each component has a file of its own, named after it (ESLint checks one component per file). Components that belong together go in one kebab-case folder, named for the group. A small block that needs its parent's variables is a render function inside the parent, not a component.
- Props are explicitly typed, preferably with an `interface`.
- **Name things plainly — clear and boring beats short or clever.** A function says what it returns or does. A variable or parameter, callback parameters included, says what it holds. Full words only: `id` and `prev` (setState updater) are fine. ESLint flags single letters, except those `eslint.config.mjs` allows.
- **A workaround is the last resort**: code that only gets around someone else's bug.
  - Before writing one, the session tries a fix in its own code or a newer version of the dependency.
  - A new one goes under For Mars to confirm in the PR description, with what the session tried first.
  - Its comment opens with `Workaround (<whose>):`, says what breaks without it, and links the upstream issue if there is one.
  - Before upgrading a dependency, the session searches for `Workaround (<its name>` and deletes the ones the new version doesn't need.

## Enums

- Use enum constants, never raw strings.
- **Maps are `Record<Enum, T>`; branching is a `switch` whose `default` asserts `never`.** Either way a new enum value fails to compile until it is handled.

## JSX & components

- **Keep the return statement an outline.** Conditional or complex JSX becomes a named render function with access to the component's scope; reusable pieces become sub-components.
- **No magic literals.** Fixed, non-user-facing literals — routes, numbers, durations, style tokens — go into an exported constant in a `constants.ts` next to the component. Copy that a test also reads (a page's heading) lives in a constant or a content file, so the test reads the same string.
