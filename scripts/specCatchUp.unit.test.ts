import {describe, expect, it} from 'vitest';
import {
  findCatchUpProblems,
  parseItemBlocks,
  type CatchUpCheck,
} from './specCatchUp';

const PATH = 'design/specs/board.md';

const BOARD = `# Board

## States

- **ST-1** An empty board.
- **ST-2** The recap shows (\`design/specs/plan.md\`):
  - completion rate
    - deeper detail
  - tasks done

## Columns

- **COL-1** The columns:
  - **COL-1-1** Todo
    - deeper detail
  - *(pending)* **COL-1-2** Done
`;

const CONTEXT = '## Context\n\n- Columns: Todo and Done.\n\n## States';
const LIST = ['board:Context', 'board:ST-2'];

const check = (overrides: Partial<CatchUpCheck> & {markdown?: string} = {}) => {
  const {markdown = BOARD, ...rest} = overrides;
  return findCatchUpProblems({
    specs: [{path: PATH, markdown}],
    list: LIST,
    base: {list: LIST, markdownByPath: new Map([[PATH, BOARD]])},
    ...rest,
  });
};

describe('parseItemBlocks', () => {
  it('finds the items with a bullet that has no sub-ID, one level in only', () => {
    expect(
      parseItemBlocks(BOARD).map(({id, hasBareBullet}) => [id, hasBareBullet]),
    ).toEqual([
      ['ST-1', false],
      ['ST-2', true],
      ['COL-1', false],
    ]);
  });
});

describe('findCatchUpProblems', () => {
  it('passes a doc whose gaps are all on the list', () => {
    expect(check()).toEqual([]);
  });

  it('reports a gap that is not on the list', () => {
    expect(check({list: []})).toEqual([
      expect.stringContaining('has no Context section'),
      expect.stringContaining('ST-2 has a bullet without a sub-ID'),
    ]);
  });

  it('reports an item on the list that the change edits, and the missing Context with it', () => {
    const markdown = BOARD.replace('tasks done', 'tasks done, out of how many');
    expect(check({markdown})).toEqual([
      expect.stringContaining("edits ST-2, so it writes the doc's Context"),
      expect.stringContaining('this change edits ST-2, so it gives'),
    ]);
  });

  it('asks for the Context once a change adds an item', () => {
    const markdown = `${BOARD}- **COL-2** Todo comes first.\n`;
    expect(check({markdown})).toEqual([
      expect.stringContaining("edits COL-2, so it writes the doc's Context"),
    ]);
  });

  it('lets a change rename a pointer in an item on the list', () => {
    const markdown = BOARD.replace('specs/plan.md', 'specs/week.md');
    expect(check({markdown})).toEqual([]);
  });

  it('reports an entry that has caught up', () => {
    const markdown = BOARD.replace('## States', CONTEXT);
    expect(check({markdown})).toEqual([
      'design/specs/catch-up.txt lists board:Context, which has caught up or is gone: delete its line.',
    ]);
  });

  it("reports an entry main's list doesn't have, once main has a list", () => {
    const markdownByPath = new Map([[PATH, BOARD]]);
    expect(check({base: {list: ['board:Context'], markdownByPath}})).toEqual([
      expect.stringContaining("lists board:ST-2, which main's list doesn't"),
    ]);
    expect(check({base: {list: null, markdownByPath}})).toEqual([]);
  });
});
