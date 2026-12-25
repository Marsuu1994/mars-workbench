---
paths:
  - "**/*.test.{ts,tsx}"
  - "e2e/**"
  - "test/**"
---

# Project tests

What only Mars Workbench's tests follow. How a test is written in any project is in `.claude/rules/common/tests.md`.

Four layers, each where it pays:

| Layer | Runner | Lives in | Talks to |
| --- | --- | --- | --- |
| unit | Vitest | `src/**/x.unit.test.ts`, next to the module | nothing — pure functions; only outside edges mocked (Supabase Auth's `getClaims`) |
| integration | Vitest | `src/**/x.int.test.ts`, next to the module | a real Postgres: services, the DAL, actions, `/api/mcp` in process; no browser, no Auth |
| component | Vitest browser mode, in Chromium | `src/**/X.component.test.tsx`, next to the component | a page's container or a component under it, given rows as its props; the server actions it calls are mocked |
| e2e | Playwright | `e2e/`, one spec per spec doc | the app on the local Supabase stack, each test signed in as its own fresh user |

CI runs all four on every push, every e2e spec included.

## Which layer

This project adds to `.claude/rules/common/tests.md › Which layer`:

- **A rule on the server, and an action's server side**: integration.
- **An action's client side** (the action it calls, the optimistic change, the rollback): component.
- **A behaviour whose parts live in different layers** is tested in each. The returning user's recap is computed on the server (integration) and shown by the empty board (component), both tests naming ST-2.
- **What only a real server shows** is e2e's too: the page getting the saved data without a reload, and a redirect. A component test can only stand in for these and for a reload, so a journey step asserts them, even when their logic lives in a lower layer.
  - `design/specs/board.md › MV-7` is the example. The integration test checks the action asks for a reload, and the component test fakes the new props. Only J12's reload shows the finished task still counted in today's ring.
- Bad: an e2e test per progress-bar state.
- Good: one completion asserting today's count went up, and the counts' edge cases in `boardService.int.test.ts`.

## Copy and spec IDs

- **Copy**: all of the app's copy is fixed UI words (`.claude/rules/project/specs.md › Content files`), so a test writes a string as the spec does.
- **Short IDs**: `design/specs/board.md` and `design/specs/design-console.md` were written before full IDs, and their tests' titles name short ones (`it('CARD-2 R4 …')`). `check:spec` takes both forms. A new or edited title uses the full ID (`board:CARD-2`).

## Unit and integration

- **Both timezones**: every unit and integration project runs once in `UTC` (Vercel) and once in `America/Los_Angeles` (`next dev` on the owner's Mac). A date bug usually shows in one of them only.
- **A real database, never a mocked DAL or Prisma**: integration tests assert the state a service leaves behind, so they survive refactors that change how it calls the DAL.
  - They run against `mars_test`, a database of its own beside the dev one. `test/integration/globalSetup.ts` creates and migrates it, and empties it before each run.
  - The setup finds a Postgres: `TEST_DATABASE_URL` in CI, else the local stack, else a cloud container's system Postgres, started on demand.
- **A fresh user per test**: `newUserId()` in `beforeEach`. Every query is scoped by userId and the app tables have no foreign key to Auth, so tests never see each other's rows. Nothing is cleaned up, and files run in parallel.
- **Build data through the services** with `test/factories.ts`, frozen at a moment from `test/time.ts`, so the data has the dates and invariants the app would give it.
  - Tests may read the database through Prisma to assert what a service left behind; app code outside the DAL may not.
  - `createEarlierDay` is the one helper that writes rows itself. The app only makes today's daily tasks and stamps a finish as it happens, so no service can write a day that has passed.
- **Freeze time with `freezeTime()`**, which fakes `Date` only, so database connections keep their timers. The integration setup restores real timers after each test.
- **A known bug is an `it.fails`** naming its issue (`#n`). The PR that fixes the bug flips it to `it`.
- **Coverage floors** in `vitest.config.mts` (`src/utils`, services and the DAL) only go up. Raise them when coverage grows, never lower them to pass. Components, actions and pages have no floor.
- **An action's integration test mocks only its two edges outside the database**: who is signed in (`getCurrentUserId`) and which pages Next reloads (`revalidatePath`, asserted by path). Everything under it runs for real.
- **`tools/list` is snapshotted** (`src/app/api/mcp/__snapshots__/`): it is what Claude sees. A change to a tool's schema or description fails until the session updates the snapshot on purpose (`npx vitest run -u`).

## Component

- **Render the page's container, or a component under it, with `renderPage`** (`test/component/renderPage.tsx`). It gives the root layout's providers, and `test/component/setup.ts` loads the app's stylesheet once.
- **Fixtures** come from the page's Design Console scenarios (`src/app/design/scenarios/<feature>/fixtures.ts`), so the console and the tests read the same week.
- **Server actions are the mock boundary**: `vi.mock('@/actions/<module>', () => ({…: vi.fn()}))`. The real module imports Prisma, which a browser can't load, so the mock takes a factory.
  - The server's answer is a revalidated page and then the action's result: `rerender` with the server's new props, then resolve the action's promise.
- **React settles every pending transition together**: an optimistic change rolls back only once every write in flight has answered. A test that leaves a save unanswered answers it before it ends, or the next test's rollbacks wait on it.
- **Read what the user sees**: computed styles (`getComputedStyle`), position on the page and focus. Read the DOM and retry with `expect.poll`. A locator built from an element (`page.elementLocator`) pins the element's text, which a move changes.
- **Widths**: the window is desktop-sized. A mobile test calls `page.viewport`, and the file resets it after each test. A page that fills its parent's height, as AppShell's `<main>` does, renders inside a full-height frame.

## Displayed objects

The demo videos (`.claude/rules/project/specs.md › This project's displayed objects`) are tested for whether they play, read off `paused` and `currentTime`, never for what a frame shows.

## e2e

- **Every test is its own user.** The fixtures (`e2e/fixtures.ts`) give each test a fresh Auth user, sign it in through the API (`storageState`) and hand it `seed`: `test/factories.ts` writing as that user.
  - A test seeds exactly what it reads, with no shared seed and no order between tests. So every test runs alone, repeatedly and in parallel (`fullyParallel`).
  - Nothing is cleaned up: CI's database is thrown away, and a local one only gathers users the dev user never sees.
  - A signed-out test overrides `storageState` with an empty one and creates no user.
- **Shared setup sits in the layer it belongs to**, never in a `beforeEach` that seeds a shared world:
  - the run (`e2e/globalSetup.ts`): reads the stack's secret key once, for every worker;
  - the test (the fixtures): `user`, `storageState` and `seed`;
  - the test body: its own `seed.*` calls. A shape a spec repeats is a small function in that spec, called explicitly.
- **One e2e spec per spec doc**: `board`, `plan`, `priorities`, `projects`, `dump`, `auth`, and `designConsole` beside the console's smoke tests. `design/specs/mcp.md` and `design/specs/shared.md` are tested in process instead, through `/api/mcp` and the services.
  - A legacy doc's spec keeps one `test.describe` per flow, named after the doc's `##` heading, until the doc migrates.
- **Both widths**: the `desktop` and `mobile` projects run every product spec. Where the two differ, the step is a helper in `e2e/actions/` that takes `isMobile`, so a test is written once.
  - A rule the spec gives for one width only is `test.skip` on the other, quoting the doc, never a skip to get green.
- **The `design-console` project**: the console draws phone widths in its own frames, so the project is desktop only. It checks that every scenario and gallery tab renders and its play steps run, and walks `design/specs/design-console.md`'s journeys. J2, the one journey a phone needs, sets a phone's window itself.
- **Any console error fails a test** (`e2e/fixtures.ts`).
- **Locate by role and visible text**, the way a user finds a control. A page can hold a hidden copy of some text, such as its other layout or a streamed Suspense chunk, so match the visible one (`expectToSee`).
- **Open the page with `openPage()`** before clicking or typing: it waits until React has hydrated the page.
- **Specs import the factories, not the app's internals**: Playwright loads TypeScript as CommonJS, which is why the Prisma client is generated as CommonJS (`prisma/schema.prisma`). A spec writes data only through `seed`, and reads through the page.
- **Let a server action land before leaving the page**: an optimistic update shows before its action saves it, and a reload or navigation right after one aborts the save. Start `waitForServerAction(page, path)` (`e2e/fixtures.ts`) before the click, and await it before you leave.
- **Timing**: CI's e2e job summary lists each spec's time per project (`npm run e2e:timing`, from the JSON report).
- **Dates stay out of e2e**: the server is another process and its clock can't be frozen, so date logic is tested at the integration layer.
  - One journey can't avoid the date: the board's look back at a day (J17, J18) needs two days of this week before today. It skips on a Monday and a Tuesday. The component tests hold its items every day.
