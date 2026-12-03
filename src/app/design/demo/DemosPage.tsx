'use client';

import {useEffect, useState} from 'react';
import Link from 'next/link';
import {ArrowLeftIcon} from '@heroicons/react/24/outline';
import {TabBar} from '@/components/ui/TabBar';
import {useBreakpoint} from '@/components/application/BreakpointProvider';
import {DemoPlayer} from './DemoPlayer';
import {
  DEMO_QUERY_PARAM,
  DEMO_TABS_LABEL,
  DEMOS_BACK_LABEL,
  DEMOS_DESCRIPTION,
  DEMOS_TITLE,
  DemoCut,
  type Demo,
} from './constants';
import {DESIGN_CONSOLE_HREF} from '../constants';

const SECONDS_PER_MINUTE = 60;

/** A demo's length in minutes and seconds: 34 → 0:34. */
const formatLength = (seconds: number) =>
  `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;

interface DemosPageProps {
  /** Newest first */
  demos: Demo[];
  /** The `?demo=` the page was opened with, if any */
  requestedSlug?: string;
}

/**
 * The Demos page: one demo under the header, or, with several, a tab per
 * demo and the selected one under them. The address names the selected demo
 * (`?demo=<slug>`), so a link can open the page on one.
 */
export const DemosPage = ({demos, requestedSlug}: DemosPageProps) => {
  const [selectedSlug, setSelectedSlug] = useState(
    () =>
      demos.find(demo => demo.slug === requestedSlug)?.slug ?? demos[0].slug,
  );
  const {isMobile} = useBreakpoint();
  const cut = isMobile ? DemoCut.MOBILE : DemoCut.DESKTOP;
  const hasTabs = demos.length > 1;
  const selectedIndex = demos.findIndex(demo => demo.slug === selectedSlug);
  const selectedDemo = demos[selectedIndex];

  // The address follows the selection, without a navigation
  useEffect(() => {
    if (!hasTabs) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get(DEMO_QUERY_PARAM) === selectedSlug) return;
    params.set(DEMO_QUERY_PARAM, selectedSlug);
    window.history.replaceState(null, '', `?${params}`);
  }, [hasTabs, selectedSlug]);

  const renderHeader = () => (
    <header className="flex flex-col gap-1">
      <Link
        href={DESIGN_CONSOLE_HREF}
        className="flex items-center gap-1 self-start text-sm text-base-content/50 hover:text-base-content"
      >
        <ArrowLeftIcon className="size-4" />
        {DEMOS_BACK_LABEL}
      </Link>
      <h1 className="text-2xl font-bold">{DEMOS_TITLE}</h1>
      <p className="max-w-2xl text-sm text-base-content/60">
        {DEMOS_DESCRIPTION}
      </p>
    </header>
  );

  const renderLength = () => (
    <span className="fx-num shrink-0 text-xs text-base-content/50">
      {formatLength(selectedDemo.lengthSeconds)}
    </span>
  );

  const renderDescription = () => (
    <p className="text-sm text-base-content/60">
      {selectedDemo.description.map(line => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
    </p>
  );

  // With tabs, the tab names the demo: its length sits beside the
  // description instead of the title
  const renderTitles = () =>
    hasTabs ? (
      <div className="flex items-baseline justify-between gap-4">
        {renderDescription()}
        {renderLength()}
      </div>
    ) : (
      <div className="flex flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight">
            {selectedDemo.title}
          </h2>
          {renderLength()}
        </div>
        {renderDescription()}
      </div>
    );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 p-6 md:p-10">
      {renderHeader()}
      {hasTabs && (
        <TabBar
          ariaLabel={DEMO_TABS_LABEL}
          labels={demos.map(demo => demo.title)}
          activeIndex={selectedIndex}
          onChange={index => setSelectedSlug(demos[index].slug)}
        />
      )}
      <section className="flex flex-col gap-3">
        {renderTitles()}
        <DemoPlayer
          key={`${selectedDemo.slug}-${cut}`}
          demo={selectedDemo}
          cut={cut}
        />
        <p className="font-mono text-xs/normal text-base-content/50">
          {selectedDemo.caption}
        </p>
      </section>
    </div>
  );
};
