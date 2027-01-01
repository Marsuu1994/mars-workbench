// Spec: design/specs/dump.md
/**
 * The Dump page's container with the server actions mocked: what each screen
 * shows, and what the page does as the user writes, dumps and scrolls.
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import {page, userEvent} from 'vitest/browser';
import {
  createDumpEntryAction,
  fetchDumpEntriesAction,
} from '@/actions/dumpActions';
import {
  DUMP_FEED_ENTRIES,
  DUMP_TODAY,
} from '@/app/design/scenarios/dump/fixtures';
import type {DumpEntryItem} from '@/lib/db/dumpEntries';
import {DUMP_ENTRY_MAX_LENGTH, toDumpPageProps} from '@/utils/dump';
import {renderPage} from '../../../../test/component/renderPage';
import {DumpPage} from './DumpPage';

// The fixtures count back from now, so the clock stands still before they
// load: noon on Wednesday, Oct 14 in Los Angeles
vi.hoisted(() => {
  vi.useFakeTimers({toFake: ['Date'], now: new Date('2026-10-14T19:00:00Z')});
});

vi.mock('@/actions/dumpActions', () => ({
  createDumpEntryAction: vi.fn(),
  fetchDumpEntriesAction: vi.fn(),
}));

type SaveResult = Awaited<ReturnType<typeof createDumpEntryAction>>;
type FeedResult = Awaited<ReturnType<typeof fetchDumpEntriesAction>>;

const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};

const SUBTITLE = 'Get it out of your head — noise, worries, ideas';
const HINT = '⌘↵to dump · Enter for a new line';
const SAVE_ERROR = 'Something went wrong, please try again.';
/** Long enough for a wrong change to have shown. */
const SETTLE_MS = 200;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const buildEntries = (count: number, label: string): DumpEntryItem[] =>
  Array.from({length: count}, (_, index) => ({
    id: `${label}-${index + 1}`,
    content: `${label} ${index + 1}`,
    createdAt: new Date(Date.now() - (index + 1) * 1000),
  }));

/** The page in a frame as tall as the window, as AppShell's <main> is. */
const renderDump = (
  entries: DumpEntryItem[],
  {
    nextCursor = null,
    totalCount = entries.length,
  }: {nextCursor?: string | null; totalCount?: number} = {},
) =>
  renderPage(
    <div className="h-dvh">
      <DumpPage
        {...toDumpPageProps(
          {data: {entries, nextCursor}},
          totalCount,
          DUMP_TODAY,
        )}
      />
    </div>,
  );

const field = page.getByRole('textbox', {name: "What's on your mind?"});
const dumpButton = page.getByRole('button', {name: 'Dump', exact: true});
const getField = () => field.element() as HTMLTextAreaElement;

/** What the page shows, its hidden parts left out. */
const readPageText = () => document.body.innerText.replace(/\s+/g, ' ');

/** The feed's entries, top to bottom: the element holding each one's text. */
const findTexts = () => page.getByRole('paragraph').elements() as HTMLElement[];
const readContents = () => findTexts().map(({textContent}) => textContent);
const getText = (start: string) =>
  findTexts().find(({textContent}) => textContent.startsWith(start))!;

/** An entry's card: its time, its text and its button. */
const getCard = (start: string) => getText(start).parentElement!;
/** The feed: the nearest box around an entry that scrolls. */
const getFeed = () => {
  let box = findTexts()[0].parentElement!;
  while (getComputedStyle(box).overflowY !== 'auto') box = box.parentElement!;
  return box;
};

/** The feed's blank cards: boxes with a height and nothing in them. */
const findPlaceholders = () =>
  [...getFeed().querySelectorAll('div')].filter(
    box => box.childNodes.length === 0 && box.clientHeight > 0,
  );
const countPlaceholders = () => findPlaceholders().length;

/** The next save, which the test answers when it is ready. */
const holdNextSave = () => {
  const save = Promise.withResolvers<SaveResult>();
  vi.mocked(createDumpEntryAction).mockReturnValueOnce(save.promise);
  return save;
};

const saved = (content: string): SaveResult => ({
  data: {id: `saved-${content}`, content, createdAt: new Date()},
});
const REFUSED = {
  error: {formErrors: [SAVE_ERROR], fieldErrors: {}},
} satisfies SaveResult;

beforeEach(async () => {
  vi.mocked(createDumpEntryAction).mockReset();
  vi.mocked(fetchDumpEntriesAction).mockReset();
  await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
});

afterEach(() => page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height));

describe('What the page shows', () => {
  it('dump:ST-1 with no entries the feed invites the user to write, under the usual header, title bar and composer', async () => {
    await renderDump([]);

    await expect
      .element(page.getByRole('heading', {name: 'Nothing here yet'}))
      .toBeVisible();
    await expect
      .element(page.getByText(/^Write anything — a thought/))
      .toBeVisible();
    await expect.element(field).toBeVisible();
    await expect.element(dumpButton).toBeVisible();
    expect(readPageText()).toContain('Week 29');
    expect(readPageText()).toContain('0 entries');
  });

  it("dump:HD-1 the header shows the week's number and dates", async () => {
    await renderDump([]);

    await expect
      .element(page.getByText('Week 29 · Jul 13 – Jul 19'))
      .toBeVisible();
  });

  it('dump:ST-2 dump:TB-1 the title bar counts every entry, the ones not loaded included', async () => {
    const {unmount} = await renderDump(buildEntries(20, 'Thought'), {
      totalCount: 21,
    });
    // The page's name is the first Dump on the page, over the field
    const name = page.getByText('Dump', {exact: true}).first();
    await expect.element(name).toBeVisible();
    expect(name.element().getBoundingClientRect().bottom).toBeLessThan(
      getField().getBoundingClientRect().top,
    );
    expect(readPageText()).toContain('21 entries');
    expect(readContents()).toHaveLength(20);
    const countRight = page
      .getByText('21 entries')
      .element()
      .getBoundingClientRect().right;
    expect(DESKTOP_VIEWPORT.width - countRight).toBeLessThan(40);
    await unmount();

    await renderDump(buildEntries(1, 'Thought'));
    expect(readPageText()).toMatch(/\b1 entry\b/);
  });

  it('dump:TB-1-1 dump:CMP-5 dump:CMP-5-1 on desktop the title bar has a description, and the composer a hint for its keys', async () => {
    await renderDump([]);

    await expect.element(page.getByText(SUBTITLE)).toBeVisible();
    expect(readPageText().replaceAll(' ', '')).toContain(
      HINT.replaceAll(' ', ''),
    );
  });

  it('dump:TB-1-2 dump:CMP-5 dump:CMP-5-2 on mobile the title bar has no description, and the composer no hint', async () => {
    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);
    await renderDump([]);

    await expect.element(dumpButton).toBeVisible();
    expect(readPageText()).not.toContain(SUBTITLE);
    expect(readPageText()).not.toContain('⌘');
    expect(readPageText()).not.toContain('Enter for a new line');
  });

  it('dump:FEED-1 dump:FEED-1-1 dump:FEED-1-2 dump:FEED-1-3 dump:FEED-2 the feed runs from the newest entry to the oldest, a heading over each day', async () => {
    const lines = {
      id: 'lines',
      content: 'First line\nSecond line',
      createdAt: new Date('2026-10-14T18:30:00Z'),
    };
    const afterMidnight = {
      id: 'after-midnight',
      content: 'Just after midnight',
      createdAt: new Date('2026-10-11T07:05:00Z'),
    };
    await renderDump([lines, ...DUMP_FEED_ENTRIES, afterMidnight]);

    expect(readContents()).toEqual([
      lines.content,
      ...DUMP_FEED_ENTRIES.map(({content}) => content),
      afterMidnight.content,
    ]);

    // Each heading, and each entry's time, in the order they show
    const marks = getFeed()
      .innerText.replace(/\s*—\s*/g, ' — ')
      .match(/^(?:\w+ — )?\w{3}, \w{3} \d+$|^\d{2}:\d{2}$/gim)
      ?.map(mark => mark.toLowerCase());
    expect(marks).toEqual([
      'today — wed, oct 14',
      '11:30',
      '11:00',
      '08:00',
      'yesterday — tue, oct 13',
      '10:00',
      '09:00',
      'sun, oct 11',
      '10:00',
      '07:00',
      '00:05',
    ]);
    expect(getCard('First line').innerText.split(/\n+/)).toEqual([
      '11:30',
      'First line',
      'Second line',
    ]);
  });

  it('dump:CMP-2 the composer has one field and one button', async () => {
    await renderDump(DUMP_FEED_ENTRIES);

    expect(
      page.getByRole('textbox').elements().length +
        page.getByRole('combobox').elements().length +
        page.getByRole('radio').elements().length +
        page.getByRole('checkbox').elements().length,
    ).toBe(1);
    const composer = getField().parentElement!;
    expect(composer.querySelectorAll('button')).toHaveLength(1);
    expect(composer.contains(dumpButton.element())).toBe(true);
  });

  it('dump:R4 dump:R4-1 a saved entry has nothing to press or type in but its Show more', async () => {
    await renderDump(DUMP_FEED_ENTRIES);
    await expect
      .element(page.getByRole('button', {name: 'Show more'}))
      .toBeVisible();

    const controls = getFeed().querySelectorAll(
      'button, a, input, textarea, select, [contenteditable], [role="button"]',
    );
    expect([...controls].map(({textContent}) => textContent)).toEqual([
      'Show more',
    ]);
  });
});

describe('A long entry', () => {
  const LINE_COUNT = 10;
  const readShownLines = (content: string) => {
    const text = getText(content);
    const {lineHeight} = getComputedStyle(text);
    return Math.round(text.clientHeight / parseFloat(lineHeight));
  };
  const buildLines = (count: number, label: string) => ({
    id: label,
    content: Array.from(
      {length: count},
      (_, index) => `${label} ${index + 1}`,
    ).join('\n'),
    createdAt: new Date(),
  });

  it('dump:FEED-3 dump:A3 shows six lines until Show more, and six again after Show less', async () => {
    await renderDump([buildLines(LINE_COUNT, 'Long'), buildLines(6, 'Short')]);

    const showMore = page.getByRole('button', {name: 'Show more'});
    await expect.element(showMore).toBeVisible();
    expect(showMore.elements()).toHaveLength(1);
    expect(readShownLines('Long 1')).toBe(6);
    expect(readShownLines('Short 1')).toBe(6);
    expect(getCard('Short 1').querySelector('button')).toBeNull();

    await userEvent.click(showMore);
    expect(readShownLines('Long 1')).toBe(LINE_COUNT);
    await expect.element(showMore).not.toBeInTheDocument();

    await userEvent.click(page.getByRole('button', {name: 'Show less'}));
    expect(readShownLines('Long 1')).toBe(6);
    await expect.element(showMore).toBeVisible();
  });
});

describe('The composer', () => {
  it('dump:CMP-1 stays in its place while the feed scrolls', async () => {
    await renderDump(buildEntries(20, 'Thought'));
    const {top} = getField().getBoundingClientRect();
    const lastCard = getCard('Thought 20');
    const cardTop = lastCard.getBoundingClientRect().top;

    const feed = getFeed();
    feed.scrollTop = feed.scrollHeight;
    await expect
      .poll(() => lastCard.getBoundingClientRect().top)
      .toBeLessThan(cardTop);
    expect(getField().getBoundingClientRect().top).toBe(top);
    expect(
      page.getByText('20 entries').element().getBoundingClientRect().bottom,
    ).toBeLessThan(top);
  });

  it('dump:CMP-3 the field grows with its text, then scrolls inside', async () => {
    await renderDump([]);
    const readHeight = () => getField().clientHeight;
    const emptyHeight = readHeight();

    await userEvent.fill(field, 'line\n'.repeat(6));
    await expect.poll(readHeight).toBeGreaterThan(emptyHeight);
    expect(getField().scrollHeight).toBe(readHeight());

    await userEvent.fill(field, 'line\n'.repeat(40));
    await expect
      .poll(() => getField().scrollHeight)
      .toBeGreaterThan(readHeight());
    const fullHeight = readHeight();
    await userEvent.fill(field, 'line\n'.repeat(80));
    await sleep(SETTLE_MS);
    expect(readHeight()).toBe(fullHeight);
  });

  it('dump:CMP-4 dump:A2 on both widths Enter starts a new line, and ⌘+Enter or Ctrl+Enter dumps', async () => {
    for (const {width, height} of [DESKTOP_VIEWPORT, MOBILE_VIEWPORT]) {
      await page.viewport(width, height);
      const {unmount} = await renderDump([]);

      for (const modifier of ['Meta', 'Control']) {
        const save = holdNextSave();
        await userEvent.click(field);
        await userEvent.keyboard('one{Enter}two');
        expect(getField().value).toBe('one\ntwo');
        expect(createDumpEntryAction).not.toHaveBeenCalled();

        await userEvent.keyboard(`{${modifier}>}{Enter}{/${modifier}}`);
        expect(createDumpEntryAction).toHaveBeenCalledExactlyOnceWith({
          content: 'one\ntwo',
        });
        await expect.element(field).toHaveValue('');
        save.resolve(saved('one\ntwo'));
        await expect.poll(readContents).toContain('one\ntwo');
        await sleep(SETTLE_MS);
        vi.mocked(createDumpEntryAction).mockClear();
      }
      await unmount();
    }
  });

  it('dump:CMP-6 a key press while characters are being composed dumps nothing', async () => {
    await renderDump([]);
    await userEvent.fill(field, 'ni hao');

    for (const modifiers of [{}, {ctrlKey: true}, {metaKey: true}]) {
      const press = new KeyboardEvent('keydown', {
        key: 'Enter',
        isComposing: true,
        bubbles: true,
        cancelable: true,
        ...modifiers,
      });
      getField().dispatchEvent(press);
      // The input method still gets its Enter
      expect(press.defaultPrevented).toBe(false);
    }
    await sleep(SETTLE_MS);
    expect(createDumpEntryAction).not.toHaveBeenCalled();
    expect(getField().value).toBe('ni hao');
  });

  it('dump:CMP-7 dump:CMP-7-1 dump:R2 dump:R2-1 an empty or blank text cannot be dumped', async () => {
    await renderDump([]);

    for (const blank of ['', '  \n ']) {
      await userEvent.fill(field, blank);
      await expect.element(dumpButton).toBeDisabled();
      await userEvent.click(field);
      await userEvent.keyboard('{Control>}{Enter}{/Control}');
      await sleep(SETTLE_MS);
      expect(createDumpEntryAction).not.toHaveBeenCalled();
      expect(getField().value).toBe(blank);
    }
    await userEvent.fill(field, 'A thought');
    await expect.element(dumpButton).toBeEnabled();
  });

  it('dump:CMP-7-2 the next entry can be typed while the last one saves, and dumped after', async () => {
    const first = holdNextSave();
    await renderDump([]);
    await userEvent.fill(field, 'First');
    await userEvent.click(dumpButton);

    await userEvent.fill(field, 'Second');
    await expect.element(dumpButton).toBeDisabled();
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    await sleep(SETTLE_MS);
    expect(createDumpEntryAction).toHaveBeenCalledTimes(1);
    expect(getField().value).toBe('Second');

    first.resolve(saved('First'));
    await expect.element(dumpButton).toBeEnabled();
    vi.mocked(createDumpEntryAction).mockResolvedValueOnce(saved('Second'));
    await userEvent.click(dumpButton);
    await expect.poll(readContents).toEqual(['Second', 'First']);
  });

  it('dump:R3 dump:R3-1 the field takes no more than 10,000 characters', async () => {
    await renderDump([]);
    expect(DUMP_ENTRY_MAX_LENGTH).toBe(10_000);

    await userEvent.fill(field, 'x'.repeat(9_999));
    getField().setSelectionRange(9_999, 9_999);
    await userEvent.keyboard('yz');
    expect(getField().value).toHaveLength(10_000);
    expect(getField().value.endsWith('xy')).toBe(true);
  });
});

describe('Saving an entry', () => {
  /** Yesterday's entries, so Today holds only what the test dumps. */
  const EARLIER = DUMP_FEED_ENTRIES.slice(2);

  it('dump:SV-1 dump:A2 the entry shows at the top of Today before the server answers', async () => {
    const save = holdNextSave();
    await renderDump(EARLIER);
    await userEvent.fill(field, 'Call the dentist');
    await userEvent.click(dumpButton);

    await expect.element(field).toHaveValue('');
    expect(readContents()).toEqual([
      'Call the dentist',
      ...EARLIER.map(({content}) => content),
    ]);
    expect(getFeed().textContent).toMatch(/^Today—Wed, Oct 14/);
    expect(readPageText()).toContain(`${EARLIER.length + 1} entries`);

    // The answer changes nothing the user sees
    save.resolve(saved('Call the dentist'));
    await userEvent.fill(field, 'Next');
    await expect.element(dumpButton).toBeEnabled();
    expect(readContents()).toHaveLength(EARLIER.length + 1);
    expect(readPageText()).toContain(`${EARLIER.length + 1} entries`);
  });

  const expectGivenBack = async () => {
    await expect.element(field).toHaveValue('Call the dentist');
    expect(readContents()).toEqual(EARLIER.map(({content}) => content));
    expect(readPageText()).toContain(`${EARLIER.length} entries`);
    const error = page.getByText(SAVE_ERROR);
    await expect.element(error).toBeVisible();
    expect(error.element().getBoundingClientRect().top).toBeGreaterThan(
      dumpButton.element().getBoundingClientRect().bottom,
    );
    await expect.element(dumpButton).toBeEnabled();
  };

  it('dump:SV-2 a refused entry leaves the feed, and its text goes back in the field', async () => {
    const save = holdNextSave();
    await renderDump(EARLIER);
    await userEvent.fill(field, 'Call the dentist');
    await userEvent.click(dumpButton);
    await expect.poll(readContents).toHaveLength(EARLIER.length + 1);

    save.resolve(REFUSED);
    await expectGivenBack();
  });

  // No issue yet: the PR that migrated this spec asks the owner for one. The
  // page doesn't catch a thrown action, so the test takes the rejection that
  // escapes it: what fails here is what the page shows.
  it.fails(
    'dump:SV-3 an entry that cannot reach the server is given back the same way',
    async () => {
      const ignoreRejection = (event: PromiseRejectionEvent) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      window.addEventListener('unhandledrejection', ignoreRejection, true);
      onTestFinished(() =>
        window.removeEventListener('unhandledrejection', ignoreRejection, true),
      );
      const save = holdNextSave();
      await renderDump(EARLIER);
      await userEvent.fill(field, 'Call the dentist');
      await userEvent.click(dumpButton);
      await expect.poll(readContents).toHaveLength(EARLIER.length + 1);

      save.reject(new TypeError('Failed to fetch'));
      await expectGivenBack();
    },
  );
});

describe('Older entries', () => {
  const FIRST_PAGE = buildEntries(20, 'Newer');
  const LAST_PAGE = buildEntries(5, 'Older');

  const scrollToEnd = () => {
    const feed = getFeed();
    feed.scrollTop = feed.scrollHeight;
  };

  it('dump:FEED-4 dump:FEED-4-1 dump:FEED-4-2 dump:A4 load at the end of the feed, behind two placeholders, until the oldest shows', async () => {
    const older = Promise.withResolvers<FeedResult>();
    vi.mocked(fetchDumpEntriesAction).mockReturnValueOnce(older.promise);
    await renderDump(FIRST_PAGE, {nextCursor: 'page-2', totalCount: 25});
    await sleep(SETTLE_MS);
    expect(fetchDumpEntriesAction).not.toHaveBeenCalled();

    scrollToEnd();
    await expect.poll(countPlaceholders).toBe(2);
    const lastCard = getCard('Newer 20').getBoundingClientRect();
    for (const placeholder of findPlaceholders()) {
      expect(placeholder.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        lastCard.bottom,
      );
    }
    expect(fetchDumpEntriesAction).toHaveBeenCalledWith({cursor: 'page-2'});

    older.resolve({data: {entries: LAST_PAGE, nextCursor: null}});
    await expect
      .poll(readContents)
      .toEqual([...FIRST_PAGE, ...LAST_PAGE].map(({content}) => content));
    scrollToEnd();
    await sleep(SETTLE_MS);
    expect(countPlaceholders()).toBe(0);
    expect(fetchDumpEntriesAction).toHaveBeenCalledTimes(1);
  });

  it('dump:FEED-4-3 an entry dumped before older ones load leaves every other entry once', async () => {
    vi.mocked(createDumpEntryAction).mockResolvedValueOnce(saved('Meanwhile'));
    vi.mocked(fetchDumpEntriesAction).mockResolvedValueOnce({
      data: {entries: LAST_PAGE, nextCursor: null},
    });
    await renderDump(FIRST_PAGE, {nextCursor: 'page-2', totalCount: 25});
    await userEvent.fill(field, 'Meanwhile');
    await userEvent.click(dumpButton);
    await expect.poll(() => readContents()[0]).toBe('Meanwhile');

    scrollToEnd();
    await expect
      .poll(readContents)
      .toEqual([
        'Meanwhile',
        ...[...FIRST_PAGE, ...LAST_PAGE].map(({content}) => content),
      ]);
  });
});
