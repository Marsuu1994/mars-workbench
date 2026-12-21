// Spec: design/specs/design-console.md
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {page, userEvent} from 'vitest/browser';
import {renderPage} from '../../../../test/component/renderPage';
import {
  installFakeVideo,
  isPlaying,
  restoreVideo,
  setInView,
} from '../../../../test/component/demoVideo';
import {DemosPage} from './DemosPage';
import {DEMOS, DemoCut, type Demo} from './constants';

const NEWEST = DEMOS[0];
const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};
/** The gallery's width (max-w-5xl) */
const GALLERY_WIDTH = 1024;

/** A later demo, made from today's with its own name and files. */
const laterDemo = (number: number): Demo => ({
  ...NEWEST,
  slug: `demo-${number}`,
  title: `Demo ${number} title`,
  description: [`Demo ${number} line one`, `Demo ${number} line two`],
  lengthSeconds: 60 + number,
  cuts: {
    [DemoCut.DESKTOP]: {
      ...NEWEST.cuts[DemoCut.DESKTOP],
      video: `/demos/demo-${number}/desktop.mp4`,
      poster: `/demos/demo-${number}/desktop-poster.webp`,
    },
    [DemoCut.MOBILE]: {
      ...NEWEST.cuts[DemoCut.MOBILE],
      video: `/demos/demo-${number}/mobile.mp4`,
      poster: `/demos/demo-${number}/mobile-poster.webp`,
    },
  },
});

/** Three demos, newest first. */
const THREE_DEMOS = [laterDemo(3), laterDemo(2), NEWEST];

const startAddress = window.location.href;
const demoInAddress = () =>
  new URLSearchParams(window.location.search).get('demo');

const boxOf = (element: Element) => element.getBoundingClientRect();
const findVideos = () => [...document.querySelectorAll('video')];
const findTabs = () => [...document.querySelectorAll('[role="tab"]')];
const selectedTab = () =>
  document.querySelector('[role="tab"][aria-selected="true"]')?.textContent;

beforeEach(() => {
  installFakeVideo();
});

afterEach(async () => {
  restoreVideo();
  window.history.replaceState(null, '', startAddress);
  await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
});

describe('one demo', () => {
  it('ST-1 PAGE-1 PAGE-2 the demo shows under the header with no tabs, its title and length on one line, then its description, video and caption', async () => {
    await renderPage(<DemosPage demos={[NEWEST]} />);

    const back = page.getByRole('link', {name: 'Design Console'});
    await expect.element(back).toHaveAttribute('href', '/design');
    await expect
      .element(page.getByRole('heading', {level: 1, name: 'Demos'}))
      .toBeVisible();
    await expect
      .element(page.getByText('Short videos of Mars Workbench in real use'))
      .toBeVisible();
    expect(document.querySelector('[role="tablist"]')).toBeNull();

    const title = page.getByRole('heading', {level: 2, name: NEWEST.title});
    const length = page.getByText('0:34', {exact: true});
    const description = page.getByText(NEWEST.description[0]);
    const secondLine = page.getByText(NEWEST.description[1]);
    const caption = page.getByText(NEWEST.caption);
    await expect.element(title).toBeVisible();
    await expect.element(length).toBeVisible();
    await expect.element(caption).toBeVisible();

    const titleBox = boxOf(title.element());
    const lengthBox = boxOf(length.element());
    const descriptionBox = boxOf(description.element());
    const secondLineBox = boxOf(secondLine.element());
    const videoBox = boxOf(findVideos()[0].parentElement!);
    const captionBox = boxOf(caption.element());
    // The length on the title's line, at its right end
    expect(lengthBox.top).toBeLessThan(titleBox.bottom);
    expect(lengthBox.bottom).toBeGreaterThan(titleBox.top);
    expect(lengthBox.right).toBeCloseTo(videoBox.right, 0);
    // Top to bottom: title, the description's two lines, video, caption
    expect(descriptionBox.top).toBeGreaterThanOrEqual(titleBox.bottom);
    expect(secondLineBox.top).toBeGreaterThanOrEqual(descriptionBox.bottom);
    expect(videoBox.top).toBeGreaterThan(secondLineBox.bottom);
    expect(captionBox.top).toBeGreaterThan(videoBox.bottom);
    // As wide as the gallery
    const pageBox = boxOf(
      page.getByRole('heading', {level: 1}).element().closest('header')!
        .parentElement!,
    );
    expect(pageBox.width).toBe(GALLERY_WIDTH);
  });
});

describe('several demos', () => {
  it('ST-2 a tab per demo by its title, newest on the left, and only the selected demo under them, its description left and its length right', async () => {
    await renderPage(<DemosPage demos={THREE_DEMOS} />);

    await expect
      .element(page.getByRole('tablist', {name: 'Demos'}))
      .toBeVisible();
    const tabs = findTabs();
    expect(tabs.map(tab => tab.textContent)).toEqual(
      THREE_DEMOS.map(demo => demo.title),
    );
    const lefts = tabs.map(tab => boxOf(tab).left);
    expect(lefts).toEqual([...lefts].sort((left, right) => left - right));
    expect(selectedTab()).toBe(THREE_DEMOS[0].title);

    // Only the selected demo, its title not repeated above it
    expect(findVideos()).toHaveLength(1);
    expect(document.querySelector('h2')).toBeNull();
    expect(document.body.textContent).not.toContain(
      THREE_DEMOS[1].description[0],
    );
    const description = page.getByText(THREE_DEMOS[0].description[0]).element();
    const length = page.getByText('1:03', {exact: true}).element();
    const videoBox = boxOf(findVideos()[0].parentElement!);
    expect(boxOf(description).left).toBeCloseTo(videoBox.left, 0);
    expect(boxOf(length).right).toBeCloseTo(videoBox.right, 0);
    expect(boxOf(length).top).toBeLessThan(boxOf(description).bottom);
  });

  it('ST-2 on a phone, tabs that do not fit on one row wrap onto more rows', async () => {
    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);
    await renderPage(<DemosPage demos={THREE_DEMOS} />);
    await expect
      .element(page.getByRole('tablist', {name: 'Demos'}))
      .toBeVisible();

    const tabs = findTabs();
    const tops = new Set(tabs.map(tab => Math.round(boxOf(tab).top)));
    expect(tops.size).toBeGreaterThan(1);
    const list = boxOf(document.querySelector('[role="tablist"]')!);
    for (const tab of tabs) {
      expect(boxOf(tab).right).toBeLessThanOrEqual(list.right);
    }
  });

  it('PAGE-3 without a demo in the address the newest is selected, and the address names it', async () => {
    await renderPage(<DemosPage demos={THREE_DEMOS} />);

    await expect.poll(demoInAddress).toBe(THREE_DEMOS[0].slug);
    expect(selectedTab()).toBe(THREE_DEMOS[0].title);
  });

  it('PAGE-3 a name no demo has selects the newest, and the address names it', async () => {
    await renderPage(
      <DemosPage demos={THREE_DEMOS} requestedSlug="no-such-demo" />,
    );

    await expect.poll(demoInAddress).toBe(THREE_DEMOS[0].slug);
    expect(selectedTab()).toBe(THREE_DEMOS[0].title);
  });

  it('PAGE-3 the address opens the page on the demo it names', async () => {
    await renderPage(
      <DemosPage demos={THREE_DEMOS} requestedSlug={THREE_DEMOS[1].slug} />,
    );

    expect(selectedTab()).toBe(THREE_DEMOS[1].title);
    expect(findVideos()[0].getAttribute('src')).toBe(
      THREE_DEMOS[1].cuts[DemoCut.DESKTOP].video,
    );
    await expect.poll(demoInAddress).toBe(THREE_DEMOS[1].slug);
  });

  it('PAGE-3 A4 pressing another tab selects its demo and names it in the address; the old video stops and the new one starts from its poster', async () => {
    await renderPage(<DemosPage demos={THREE_DEMOS} />);
    const oldVideo = findVideos()[0];
    setInView(1);
    await expect.poll(() => isPlaying(oldVideo)).toBe(true);

    await userEvent.click(page.getByRole('tab', {name: THREE_DEMOS[2].title}));

    await expect.poll(selectedTab).toBe(THREE_DEMOS[2].title);
    await expect.poll(demoInAddress).toBe(THREE_DEMOS[2].slug);
    const [newVideo] = findVideos();
    expect(findVideos()).toHaveLength(1);
    expect(isPlaying(oldVideo)).toBe(false);
    expect(newVideo).not.toBe(oldVideo);
    expect(newVideo.getAttribute('src')).toBe(
      THREE_DEMOS[2].cuts[DemoCut.DESKTOP].video,
    );
    expect(isPlaying(newVideo)).toBe(false);
    expect(newVideo.parentElement!.querySelector('button')).toBeNull();
    const poster = newVideo.parentElement!.querySelector('img')!;
    expect(poster.getAttribute('src')).toBe(
      THREE_DEMOS[2].cuts[DemoCut.DESKTOP].poster,
    );
    expect(getComputedStyle(poster).visibility).toBe('visible');

    setInView(0.5);
    await expect.poll(() => isPlaying(newVideo)).toBe(true);
    expect(newVideo.currentTime).toBe(0);
  });
});
