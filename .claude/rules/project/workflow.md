# Project workflow

What every session in Mars Workbench follows, beside `.claude/rules/common/workflow.md`.

## Production data

- **Local work never touches production.** `.env.local` points at the local Supabase stack, and `next dev` and the local scripts refuse any other database or Supabase URL.
- Production credentials live only in `.env.prod`. `npm run db:deploy:prod` uses them, and a session runs it only when the owner asks.

## Issue titles

An issue's title says what to do. When the issue belongs to a page, its title opens with the page's name.

- Good: `Board: move focus to the next Todo card after finishing one by keyboard`.

## Bugs seen only on a device

For a bug seen only on a device (iOS, WebKit, the installed app), the session asks the owner for a screenshot or recording before trying headless Chromium.

## Session log

`design/session-log.md` is a local session's parking lot for notes and ideas that would derail the task. Before the session's final PR opens, the session wraps it up:

1. It reports each note to the owner, with where it should go: an issue, a spike, a doc, or nowhere.
2. Once the owner agrees, it moves or drops each note, and leaves only the file's header.
