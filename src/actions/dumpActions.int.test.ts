// Spec: design/specs/dump.md
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {revalidatePath} from 'next/cache';
import {getCurrentUserId} from '@/lib/auth/getCurrentUserId';
import {prisma} from '@/lib/prisma';
import {newUserId} from '../../test/factories';
import * as dumpActions from './dumpActions';

// An action's two edges outside the database: who is signed in, and which
// pages Next reloads once the action returns
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}));
vi.mock('@/lib/auth/getCurrentUserId', () => ({getCurrentUserId: vi.fn()}));

const {createDumpEntryAction, fetchDumpEntriesAction, countDumpEntriesAction} =
  dumpActions;

let userId: string;

const signInAs = (id: string) =>
  vi.mocked(getCurrentUserId).mockResolvedValue(id);

/** What the page reads when it opens: the newest entries and the count. */
const openDump = async () => {
  const {data} = await fetchDumpEntriesAction({});
  return {
    contents: data?.entries.map(({content}) => content),
    nextCursor: data?.nextCursor,
    count: await countDumpEntriesAction(),
  };
};

beforeEach(() => {
  userId = newUserId();
  signInAs(userId);
  vi.mocked(revalidatePath).mockClear();
});

describe('createDumpEntryAction', () => {
  it('dump:A2 dump:R1 saves the text as written, without the blank space around it', async () => {
    const result = await createDumpEntryAction({
      content: ' \n 想换个工作\n\n  maybe  the CV first \n ',
    });

    const content = '想换个工作\n\n  maybe  the CV first';
    expect(result).toMatchObject({data: {content}});
    expect(await openDump()).toMatchObject({contents: [content], count: 1});
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([['/kanban/dump']]);
  });

  it('dump:R2 dump:R2-2 refuses an empty or blank text', async () => {
    for (const content of ['', ' \n\t ']) {
      expect(await createDumpEntryAction({content})).toHaveProperty('error');
    }
    expect(await countDumpEntriesAction()).toBe(0);
  });

  it('dump:R3 dump:R3-2 refuses a text longer than 10,000 characters', async () => {
    expect(
      await createDumpEntryAction({content: 'x'.repeat(10_001)}),
    ).toHaveProperty('error');
    expect(await countDumpEntriesAction()).toBe(0);

    expect(
      await createDumpEntryAction({content: 'x'.repeat(10_000)}),
    ).toHaveProperty('data');
    expect(await countDumpEntriesAction()).toBe(1);
  });

  it('dump:R6 dump:R7 stores the entry in a week with no plan, and makes nothing else of it', async () => {
    await createDumpEntryAction({content: 'Renew passport by Friday'});

    expect(
      await prisma.dumpEntry.findMany({
        where: {userId},
        select: {content: true, isProcessed: true},
      }),
    ).toEqual([{content: 'Renew passport by Friday', isProcessed: false}]);
    expect(await prisma.task.count({where: {userId}})).toBe(0);
    expect(await prisma.project.count({where: {userId}})).toBe(0);
  });
});

describe('What the page reads', () => {
  it('dump:ST-1 with no entries the server sends none and a count of 0', async () => {
    expect(await openDump()).toEqual({
      contents: [],
      nextCursor: null,
      count: 0,
    });
  });

  it('dump:ST-2 the server sends the newest 20 entries and the count of all of them', async () => {
    for (let index = 1; index <= 21; index++) {
      await createDumpEntryAction({content: `Thought ${index}`});
    }

    const {contents, count} = await openDump();
    expect(contents).toEqual(
      Array.from({length: 20}, (_, index) => `Thought ${21 - index}`),
    );
    expect(count).toBe(21);
  });

  it("dump:R5 the server sends and counts only the user's own entries", async () => {
    signInAs(newUserId());
    await createDumpEntryAction({content: 'Not yours'});

    signInAs(userId);
    await createDumpEntryAction({content: 'Yours'});
    expect(await openDump()).toMatchObject({contents: ['Yours'], count: 1});
  });

  it('dump:R4 dump:R4-2 the server only saves, reads and counts entries', () => {
    expect(Object.keys(dumpActions).sort()).toEqual([
      'countDumpEntriesAction',
      'createDumpEntryAction',
      'fetchDumpEntriesAction',
    ]);
  });
});
