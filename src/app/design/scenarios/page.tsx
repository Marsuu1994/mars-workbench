import Link from 'next/link';
import {
  ArrowLeftIcon,
  Squares2X2Icon,
  TableCellsIcon,
  PencilSquareIcon,
  InboxArrowDownIcon,
  MapIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import {ConsoleLinkCard, type ConsoleLinkCardProps} from '../ConsoleLinkCard';

/* Scenario index. Each entry is a page that composes real page components
   with fixture data — the screen-level source of truth that replaced the
   per-feature HTML mockups. */
const SCENARIOS: ConsoleLinkCardProps[] = [
  {
    href: '/design/scenarios/board',
    title: 'Board',
    note: 'New user, returning recap, mid-week board, and the backlog on both breakpoints.',
    icon: Squares2X2Icon,
  },
  {
    href: '/design/scenarios/priorities',
    title: 'Priorities',
    note: 'Populated matrix, tracked cards, track popover, no-plan fallback, mobile track sheet, add-task modal.',
    icon: TableCellsIcon,
  },
  {
    href: '/design/scenarios/plan',
    title: 'Plan',
    note: "Create and edit forms under the Plan hub's tabs, the review-changes panel, and the template modal.",
    icon: PencilSquareIcon,
  },
  {
    href: '/design/scenarios/projects',
    title: 'Projects',
    note: 'No projects, list + detail, all steps done, no plan / between weeks, and the project and step modals with their confirms.',
    icon: MapIcon,
  },
  {
    href: '/design/scenarios/dump',
    title: 'Dump',
    note: 'Populated day-grouped feed (Today / Yesterday / older) and the empty state.',
    icon: InboxArrowDownIcon,
  },
  {
    href: '/design/scenarios/auth',
    title: 'Auth',
    note: 'Login (rest, sign-in failed), the OAuth consent page (request, invalid link) and the settings overlay.',
    icon: UserCircleIcon,
  },
];

export default function ScenariosIndexPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6 md:p-10">
      <div className="flex flex-col gap-1">
        <Link
          href="/design"
          className="flex items-center gap-1 text-sm text-base-content/50 hover:text-base-content"
        >
          <ArrowLeftIcon className="size-4" />
          Design Console
        </Link>
        <h1 className="text-2xl font-bold">Scenarios</h1>
        <p className="max-w-2xl text-sm text-base-content/60">
          Real page components rendered with fixture data across the states that
          are hard to reach against live data. These are the screen-level source
          of truth.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {SCENARIOS.map(scenario => (
          <ConsoleLinkCard key={scenario.href} {...scenario} />
        ))}
      </div>
    </div>
  );
}
