---
paths:
  - "**/*.md"
  - "scripts/**"
  - "eslint.config.mjs"
---

# Adding a rule

Every rule has one home, and everything else points to it (`.claude/rules/doc-style.md › One home`).

- Code taste goes in a file in `.claude/rules/` with `paths:`. A rule every task needs goes in one with no `paths:`.
- A rule for one kind of file goes in that kind's own doc, listed in `AGENTS.md › Where the rules live` or in `.claude/rules/doc-style.md › Each kind of doc`. For example, how to write a test goes in `.claude/rules/tests.md`.
- A rule a linter or script can check goes into the tool, with at most one line in a rule file.
- Before adding a rule, read the whole doc it goes into for rules it would repeat. Move what they share into one place they all point to, or write only what is new and say which rule the rest follows.
