// Spec: design/specs/design-console.md
import {afterEach, describe, expect, it} from 'vitest';
import {page} from 'vitest/browser';
import {renderPage} from '../../../test/component/renderPage';
import {DesignGallery} from './DesignGallery';

const DESKTOP_VIEWPORT = {width: 1280, height: 800};
const MOBILE_VIEWPORT = {width: 390, height: 844};

const boxOf = (element: Element) => element.getBoundingClientRect();

const findCards = () => ({
  scenarios: page.getByRole('link', {name: /^Scenarios/}).element(),
  demos: page.getByRole('link', {name: /^Demos/}).element(),
});

afterEach(async () => {
  await page.viewport(DESKTOP_VIEWPORT.width, DESKTOP_VIEWPORT.height);
});

describe('the gallery', () => {
  it('ENTRY-1 ENTRY-2 two link cards sit between the header and the tabs, side by side on desktop, and the header holds only the title and description', async () => {
    await renderPage(<DesignGallery />);
    const {scenarios, demos} = findCards();

    // Each card: an icon, its title, a one-line description, an arrow; the
    // whole card is the link
    expect(scenarios.getAttribute('href')).toBe('/design/scenarios');
    expect(demos.getAttribute('href')).toBe('/design/demo');
    expect(scenarios.textContent).toBe(
      'ScenariosReal pages with fixture data, state by state',
    );
    expect(demos.textContent).toBe(
      'DemosShort videos of Mars Workbench in real use',
    );
    for (const card of [scenarios, demos]) {
      const icons = [...card.querySelectorAll('svg')];
      expect(icons).toHaveLength(2);
      expect(boxOf(icons[1]).right).toBeGreaterThan(
        boxOf(card).right - boxOf(card).width / 8,
      );
    }

    // Between the header and the tabs
    const header = document.querySelector('header')!;
    const tabs = page
      .getByRole('tablist', {name: 'Component layers'})
      .element();
    expect(boxOf(scenarios).top).toBeGreaterThan(boxOf(header).bottom);
    expect(boxOf(tabs).top).toBeGreaterThan(boxOf(scenarios).bottom);

    // Side by side, each half the width, Scenarios on the left
    expect(boxOf(scenarios).top).toBe(boxOf(demos).top);
    expect(boxOf(scenarios).right).toBeLessThan(boxOf(demos).left);
    expect(boxOf(scenarios).width).toBeCloseTo(boxOf(demos).width, 0);
    const pageWidth = boxOf(header).width;
    expect(boxOf(scenarios).width).toBeGreaterThan(pageWidth * 0.45);

    // The header: the title and description across its width, nothing else
    expect(header.querySelectorAll('a, button')).toHaveLength(0);
    const description = header.querySelector('p')!;
    expect(boxOf(header).width).toBe(boxOf(scenarios.parentElement!).width);
    expect(boxOf(description).left).toBe(boxOf(header).left);
  });

  it('ENTRY-1 on a phone the cards are stacked, Scenarios on top', async () => {
    await page.viewport(MOBILE_VIEWPORT.width, MOBILE_VIEWPORT.height);
    await renderPage(<DesignGallery />);
    const {scenarios, demos} = findCards();

    expect(boxOf(demos).top).toBeGreaterThanOrEqual(boxOf(scenarios).bottom);
    expect(boxOf(scenarios).left).toBe(boxOf(demos).left);
    expect(boxOf(scenarios).width).toBe(boxOf(demos).width);
  });
});
