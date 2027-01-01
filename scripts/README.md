# Scripts

The repository's checks and the local stack's commands. Most are npm scripts in `package.json`. `mars-harness` holds the shared ones (`compare.sh` there lists them), so they change there first, unless the owner asks to try a change in one project (`AGENTS.md › Shared harness`).

## Before a push

`npm run check` runs the eight static checks in a row and stops at the first that fails: `format:check`, `lint`, `typecheck`, `knip`, `check:themes`, `check:spec`, `check:duplicate-types` and `check:docs`. What else a push needs: `.claude/rules/common/issues-and-prs.md › Version Control › Before every push`.

## The checks

CI runs each of these as a job of `.github/workflows/ci.yml`, on every push:

- `check:themes` (`check-theme-vars.mjs`): every theme declares the same CSS variables, and no keyframe mixes a colour from a variable (`.claude/rules/project/design.md › FX utilities`).
- `check:spec` (`checkSpec.ts`): it holds three things.
  - Every item in a spec v2 doc has a test that names it (`specCoverage.ts`).
  - The legacy docs in `design/specs/legacy.txt` only get fewer (`.claude/rules/project/specs.md › Legacy docs`).
  - What `design/specs/catch-up.txt` lists only gets less (`specCatchUp.ts`, `.claude/rules/project/specs.md › Catching up`).
- `check:duplicate-types` (`checkDuplicateTypes.ts`): no type under `src/` repeats another's shape.
- `check:docs` (`checkDocs.mts`): every doc follows `.claude/rules/common/doc-style.md`.

These run in workflows of their own, when a pull request opens, gets a push or has its description edited:

- `check:doc-review` (`checkDocReview.mts`): a PR that changes a rule doc says `doc-reviewer` passed it (`.claude/agents/doc-reviewer.md › The rule docs`).
- `check:doc-growth` (`checkDocGrowth.mts`): a doc past main's budget in `docBudgets.json` has the owner's approval line.
- `check:mockup-links` (`check-mockup-links.mjs`): every mockup a PR changes is linked from its description, and its freshness script is the one in `mockup-latest.html` (`.claude/rules/common/mockups.md`).

`check:review-log` (`check-review-log.mjs`) runs on every push and on each review the owner submits (`.claude/rules/common/reviews.md`).

Run locally, `check:doc-review` and `check:doc-growth` read the description from `PR_BODY`. `check:mockup-links` and `check:review-log` need `GITHUB_REPOSITORY` and `PR_NUMBER`.

## The local stack

These refuse any database but the local one (`localEnv.ts`):

- `setup.mjs`: `npm run setup` and `npm run up`, from a fresh checkout to a running app.
- `localDb.ts`: `npm run db:setup`, `db:reset` and `db:stop`.
- `seed.ts`: the dev user and a week of data, dated from today.
- `devSession.ts`: `npm run dev:session`, which signs in as the dev user.
- `localAuth.ts`: creates and signs in a user, for the seed, the dev session and e2e, and registers an OAuth client for e2e.

## Reports

- `writeDocReviewBrief.mts`: `npm run brief:doc-review`, the brief for a `doc-reviewer` round.
- `e2e-timing.mjs`: `npm run e2e:timing`, how long each e2e spec takes, from Playwright's JSON report.

## Lists the checks read

- `docBudgets.json`: the word budget of each kind of doc.
