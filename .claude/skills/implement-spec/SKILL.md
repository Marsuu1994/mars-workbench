---
name: implement-spec
description: Building a page's *(pending)* spec items — a test for each at the layer its logic lives in, the code, the markers dropped, the Design Console synced — then reviewed by the implement-spec-reviewer agent before the push. Use when the owner asks to implement or build a design whose spec has pending or removing items (实现、按 spec 做). Not for writing the spec (write-spec), not for designing (ui-design), and not for a change whose spec has no pending items.
---

# Implement spec — from pending items to built and tested

The scope is the spec: the items still marked *(pending)* or *(removing)* on the page. The spec says what each item does and the decided mockup how it looks. What to do where the spec doesn't settle something:

- Behaviour no item states: decide, build the smallest thing that fits the design, and report the decision at the end (step 5). Ask the owner first only when the decision would change data, change a rule the server holds, reach another page, or go against an item.
- A question the spec left open (the inputs say where to find them): stop on the items it touches and raise it with the owner. A spec is settled before it is built, so an open question means the step before this one isn't finished.
- A part of the mockup that can't be built as drawn: raise it first (AGENTS.md › UI Workflow).

## 1. Read

`.claude/context/implement-spec-context.md`, and everything it points to: the standard and the inputs.

## 2. Plan

First the size. Count the items to build, the pending ones and the ones to remove. With more than 30, stop before writing anything and ask the owner whether to split the build. Put a proposed split in the question: which areas go into which PR (the data layer, a column, a modal), in what order, with the journeys in the last PR since they cross every area. Then build what the owner chooses, whether that is one PR or several. With 30 or fewer, the build is one PR. In a design handoff, the build is one PR either way (`design-handoff` skill). For a harness change the build needs, such as a new test layer, ask the owner where it goes (AGENTS.md › Version Control).

Then, for each item, decide before writing it:

- the layer, or layers, that hold it (`test/README.md` › Which layer). When no layer fits, stop there and raise it with the owner;
- which items share a test (`test/README.md` › Spec IDs);
- the data it needs: a new state usually means a new fixture in the scenarios' `fixtures.ts`, which the Design Console and the component tests share.

## 3. Build

Item by item, or a few that share a test at a time:

1. Write the test from the item's text, before the code (`test/README.md` › Spec IDs).
2. Run it and see it fail because the item isn't built (`test/README.md` › Every test).
3. Build the item (AGENTS.md › Layers, › Coding Conventions, › UI Workflow).
4. Run the test until it passes, then drop the item's *(pending)* marker. For an item marked *(removing)*, delete the item, its test and the code that only it needed.

A journey's e2e test runs with `npx playwright test e2e/<page>.spec.ts`. Sync the Design Console as the UI lands, and once every item the mockup shows is built, delete the mockup (AGENTS.md › UI Workflow).

## 4. Review

1. Run the checks in AGENTS.md › Version Control › Before every push, `npm run test:e2e` included.
2. Check first what reviewers keep finding, each against its rule: every assertion was broken once and turned red (`test/README.md` › Every test); each item is held in its layer (› Which layer). Keep a list of the breaks as you make them: the line changed, the test run, and that it turned red. The reviewer reads this list and runs nothing, so a break that isn't on it wasn't made.
3. Spawn the `implement-spec-reviewer` agent with its brief: the spec's path, the IDs this change built and removed, the mockup's path, the base to diff against, the checks step 1 ran with their results, and the list of breaks from step 2.
4. Act on the report:
   - An item's FAIL: fix it, then search the whole diff for the same mistake and fix every instance, not only the lines the reviewer named.
   - An UNSURE: run the check it names yourself (break the line it names, see the test it names turn red), then put the code back. A test that turned red settles it; one that didn't is fixed like a FAIL.
   - A rule finding: fix it everywhere the pattern appears in the diff, and show it gone with `npm run lint` or a search. It needs no new round.
   - A FAIL you think is wrong: it goes to the owner with both readings.
5. When an item failed, or an UNSURE's check showed a test that can't fail, review again, narrowly: continue the same reviewer agent with a message (its agent ID, through `SendMessage`) naming those IDs and the fixes. Where it can't be continued, spawn a fresh one whose brief names only those IDs and the commit last reviewed. A change gets three rounds at most, counted from its first; rebuilding its tests doesn't start the count again. What still fails after the third goes into the report.
6. When AGENTS.md › UI Workflow calls for a browser check, spawn `ui-verifier` with its own brief. The two reviews stay separate.

## 5. Report

Update the docs Before every push asks for. Then report to the owner, and put in the PR description:

- the items built and removed, by ID;
- the reviewers' verdicts, round by round, and what still fails after the last one;
- each decision you made on behaviour no item states, and what the reviewer listed as unspecified, for the owner to keep or turn down. One the owner keeps becomes a spec item with a test; one turned down comes out of the code.
