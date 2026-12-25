---
paths:
  - "**/*.md"
  - "scripts/**"
  - "eslint.config.mjs"
---

# Adding a rule

Every rule has one home, and everything else points to it (`.claude/rules/common/doc-style.md › One home`).

- Every rule goes in a file in `.claude/rules/`. `AGENTS.md` and a folder's README hold facts, commands and maps, and point to the rules.
- A rule that holds in any project goes in `.claude/rules/common/`, and one that holds in this project alone in `.claude/rules/project/`.
- A file whose rules are for one kind of file names that kind in `paths:`. For example, how to write a test goes in `.claude/rules/common/tests.md`. A file whose rules every task needs has no `paths:`.
- A rule a linter or script can check goes into the tool, with at most one line in a rule file.
- Before adding a rule, read the whole doc it goes into for rules it would repeat. Move what they share into one place they all point to, or write only what is new and say which rule the rest follows.
