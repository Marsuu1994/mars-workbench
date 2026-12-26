/**
 * How the spec v2 docs written before sub-IDs and Context catch up with the
 * rules (`.claude/rules/common/adding-a-rule.md › What a new rule does to old
 * work`), as pure text checks. What is still behind is on a list that only
 * gets shorter: an item whose bullets have no sub-ID (`board:ST-2`), or a doc
 * with no Context section (`board:Context`). `npm run check:spec` runs them.
 */
import {parseSpecItems, type Spec} from './specCoverage';

/** The list of what still has to catch up. */
export const CATCH_UP_LIST_PATH = 'design/specs/catch-up.txt';

const CONTEXT_ENTRY = 'Context';
const CONTEXT_HEADING = /^## Context\s*$/m;

/** A bullet directly under an item: one level in, never deeper. */
const ITEM_BULLET = /^ {2}- /;

/** A pointer or a path in backticks: a renamed file isn't an edit to the item. */
const POINTER = /`[^`]*(?:\/|›)[^`]*`/g;

interface ItemBlock {
  id: string;
  /** The item's line and everything indented under it */
  text: string;
  hasBareBullet: boolean;
}

export interface CatchUpCheck {
  /** Every spec v2 doc now */
  specs: Spec[];
  /** The list now */
  list: string[];
  /** Main where this branch left it */
  base: {
    /** Its list; null before main has one */
    list: string[] | null;
    /** Its spec v2 docs, by path */
    markdownByPath: Map<string, string>;
  };
}

const specNameOf = (specPath: string) =>
  specPath.replace(/^design\/specs\//, '').replace(/\.md$/, '');

/** Every item in a doc with what sits under it, in order. */
export const parseItemBlocks = (markdown: string): ItemBlock[] => {
  const blocks: ItemBlock[] = [];
  let current: ItemBlock | null = null;
  for (const line of markdown.split('\n')) {
    const isIndented = line.startsWith(' ');
    if (!isIndented && line !== '') {
      const [item] = parseSpecItems(line);
      current = item ? {id: item.id, text: line, hasBareBullet: false} : null;
      if (current) blocks.push(current);
      continue;
    }
    if (!current || !isIndented) continue;
    current.text += `\n${line}`;
    if (ITEM_BULLET.test(line) && parseSpecItems(line).length === 0) {
      current.hasBareBullet = true;
    }
  }
  return blocks;
};

const withoutPointers = (text: string) => text.replace(POINTER, '');

/** The IDs of the items this branch adds, or edits beyond a pointer. */
const findEditedIds = (blocks: ItemBlock[], baseMarkdown: string) => {
  const baseTextById = new Map(
    parseItemBlocks(baseMarkdown).map(({id, text}) => [
      id,
      withoutPointers(text),
    ]),
  );
  return blocks
    .filter(({id, text}) => baseTextById.get(id) !== withoutPointers(text))
    .map(({id}) => id);
};

/**
 * What keeps the list honest, one sentence each:
 * - what breaks the rules and isn't on the list is fixed;
 * - what is on the list and no longer breaks them leaves it;
 * - the list only gets shorter than on main;
 * - an item on the list that a change edits is fixed in that change, and a
 *   doc on it gets its Context once a change adds or edits an item in it.
 */
export const findCatchUpProblems = ({
  specs,
  list,
  base,
}: CatchUpCheck): string[] => {
  const problems: string[] = [];
  const listed = new Set(list);
  const behind = new Set<string>();

  for (const {path, markdown} of specs) {
    const name = specNameOf(path);
    const blocks = parseItemBlocks(markdown);
    const baseMarkdown = base.markdownByPath.get(path);
    const editedIds =
      baseMarkdown === undefined ? [] : findEditedIds(blocks, baseMarkdown);

    if (!CONTEXT_HEADING.test(markdown)) {
      const entry = `${name}:${CONTEXT_ENTRY}`;
      behind.add(entry);
      if (!listed.has(entry)) {
        problems.push(
          `${path} has no Context section (\`.claude/rules/common/specs.md › Spec v2\`).`,
        );
      } else if (editedIds.length > 0) {
        problems.push(
          `${path}: this change adds or edits ${editedIds.join(', ')}, so it writes the doc's Context too, and deletes ${entry} from ${CATCH_UP_LIST_PATH}.`,
        );
      }
    }

    for (const {id, hasBareBullet} of blocks) {
      if (!hasBareBullet) continue;
      const entry = `${name}:${id}`;
      behind.add(entry);
      if (!listed.has(entry)) {
        problems.push(
          `${path}: ${id} has a bullet without a sub-ID — start it with \`**${id}-1**\` (\`.claude/rules/common/specs.md › Items and IDs\`).`,
        );
      } else if (editedIds.includes(id)) {
        problems.push(
          `${path}: this change edits ${id}, so it gives each of its bullets a sub-ID too, and deletes ${entry} from ${CATCH_UP_LIST_PATH}.`,
        );
      }
    }
  }

  for (const entry of list) {
    if (!behind.has(entry)) {
      problems.push(
        `${CATCH_UP_LIST_PATH} lists ${entry}, which has caught up or is gone: delete its line.`,
      );
    } else if (base.list && !base.list.includes(entry)) {
      problems.push(
        `${CATCH_UP_LIST_PATH} lists ${entry}, which main's list doesn't: the list only gets shorter, so fix it instead.`,
      );
    }
  }

  return problems;
};
