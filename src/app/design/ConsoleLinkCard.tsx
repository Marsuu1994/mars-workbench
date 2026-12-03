import Link from 'next/link';
import type {ComponentType} from 'react';
import {ArrowRightIcon} from '@heroicons/react/24/outline';

export interface ConsoleLinkCardProps {
  href: string;
  title: string;
  note: string;
  icon: ComponentType<{className?: string}>;
}

/** A card that is one link: an icon, a title, a one-line note and an arrow
    at its right end. The console's way into its pages. */
export const ConsoleLinkCard = ({
  href,
  title,
  note,
  icon: Icon,
}: ConsoleLinkCardProps) => (
  <Link
    href={href}
    className="fx-card group flex items-center gap-4 rounded-xl border border-base-content/10 bg-base-100 p-4"
  >
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
      <Icon className="size-5" />
    </span>
    <div className="min-w-0 flex-1">
      <div className="font-semibold">{title}</div>
      <div className="text-sm text-base-content/50">{note}</div>
    </div>
    <ArrowRightIcon className="size-4 shrink-0 text-base-content/30 transition-transform group-hover:translate-x-0.5" />
  </Link>
);
