# Tests

The helpers the tests share, and the commands that run them. How a test is written: `.claude/rules/common/tests.md` and `.claude/rules/project/tests.md`.

Shared helpers live here in `test/`:

- `component/`: what the component tests share:
  - `renderPage.tsx`: the page's providers;
  - `setup.ts`: the app's stylesheet;
  - `pointerCommands.ts`: the pointer held down, and a drag with the mouse or a finger;
  - `addressBar.ts`: Next's search params, read off the test window's address;
  - `reducedMotion.ts`: the browser's reduced-motion setting;
  - `touchPointer.ts`: a finger in place of a mouse;
  - `demoVideo.ts`: a fake video for the demo player;
- `factories.ts`: data written through the services (and, for an earlier day of the week, straight to the table: `.claude/rules/project/tests.md › Build data through the services`);
- `drag.ts`: a drag with the mouse or a held finger, for component and e2e tests;
- `time.ts`: frozen moments of one week;
- `buildTask.ts`: DAL rows for unit tests;
- `seedData.ts` and `seedWeek.ts`: the dev user's seeded week (`npm run db:seed`);
- `integration/`: the database's setup.

## Commands

```bash
npm test               # every Vitest layer: test:coverage, then test:component
npm run test:unit      # unit only: no database
npm run test:component # component only: Chromium, no database
npm run test:coverage  # what CI runs for unit + integration, failing below the coverage floors
npm run check:spec     # every spec v2 item is held by a test that names it (CI); -- --list <page> lists them
npm run test:e2e       # Playwright: every spec in both widths, reuses a running npm run dev
npx vitest run src/services/syncService.int.test.ts   # one file
npx playwright test e2e/board.spec.ts --project=mobile  # one spec at one width
```
