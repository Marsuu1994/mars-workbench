---
paths:
  - "design/specs/**"
---

# Project specs

What only Mars Workbench's specs follow. How a spec is written in any project is in `.claude/rules/common/specs.md`.

## Formats in this folder

- `design/specs/board.md` and `design/specs/design-console.md` were written before sub-IDs and Context, so they catch up as they are edited (`› Catching up`).
- An app-wide decision and its reasons live in `design/baseline.md › Architecture Decision`, not only in the spike.
- The docs `design/specs/legacy.txt` lists are legacy docs (`› Legacy docs`).
- A page without a screen, such as sync or MCP, has only the sections it needs. MCP's Actions are its tools, one row per tool.

## Server side

- **The Actions table has one more column**, Server action, between Where & how and Result. A client-only action's server action is `—`.
- **States** say what the server returns in each, as well as what the screen shows for it.
- **Rules** say where each limit holds: on the page (UI) or on the server.
- **Both sides of a limit**: when the UI stops the user from changing data in some way, the server refuses it too. That refusal is an item of its own in Rules (`design/specs/board.md › R4` on the board, `design/specs/board.md › R1` on the server).
  - A data rule lives where every write path passes (`.claude/rules/project/layers.md › Data rules`), so the limit holds on the server too.
  - Only the owner makes an exception, never the agent. Its item says the server doesn't hold the limit, and which writes stay free of it.
  - The exception so far is `design/specs/board.md › R6`: only the board limits pulling to a group's next task.
- **Ask the owner first** before a spec or a build changes data, or a rule the server holds.

## Content files

The app has no content files. All its copy is fixed UI words in `src/i18n/en.json`, so an item may quote it. What a user typed, such as a task's title, is named and never quoted.

## Motion

A motion's item differs from `.claude/rules/common/specs.md › Writing items from a design` in two ways:

- It names the motion by its `fx-*` utility, not by the component that plays it.
- It leaves out how long the motion lasts and its curve, which are the utility's (`.claude/rules/project/design.md › Motion`).

## This project's displayed objects

The demo videos on the Demos page are the only displayed objects. The board's motions are feedback on what the user does, so they get items (`› Motion`).

## Catching up

`design/specs/catch-up.txt` lists what the spec v2 docs still lack: `board:ST-2` is an item whose bullets have no sub-ID, and `board:Context` a doc with no Context section. How such a list works: `.claude/rules/common/adding-a-rule.md › What a new rule does to old work`.

What `npm run check:spec` holds, comparing with main where the branch left it:

- the list: it only gets shorter, and an entry leaves it in the change that fixes it;
- an item on the list: a change that edits it gives each of its bullets a sub-ID, and names them in the tests' titles;
- a doc on the list: a change that adds or edits any of its items writes its Context;
- a pointer renamed in an item isn't an edit.

## Legacy docs

The docs not migrated yet keep the old format: one flow per `##` heading, separated by `---`. Each has `### Trigger / Entry Point` and `### Steps`, and optionally `### Rules`. They state facts, not UI detail or decisions.

- A legacy doc can be corrected, but not grown. Fixing a wrong sentence is fine.
- A new flow, step or rule means migrating the whole doc to spec v2 first, a task of its own: `write-spec` stops and tells the owner.

What `npm run check:spec` holds, comparing with main where the branch left it:

- new docs: a doc not in `design/specs/legacy.txt` is written in spec v2, so it has IDs;
- the list: it only gets shorter, and a doc leaves it in the change that gives it IDs;
- growth: a doc on the list may not have more headings or list items than on main.
