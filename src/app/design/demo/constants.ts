/** The two cuts of a demo's video: the player picks one by the window's width. */
export enum DemoCut {
  DESKTOP = 'desktop',
  MOBILE = 'mobile',
}

/** One cut's files, and the name a screen reader reads the video by. */
interface DemoCutMedia {
  video: string;
  poster: string;
  label: string;
}

export interface Demo {
  /** Its short name in the address (`?demo=<slug>`) */
  slug: string;
  title: string;
  /** Two lines, shown one under the other */
  description: [string, string];
  lengthSeconds: number;
  caption: string;
  cuts: Record<DemoCut, DemoCutMedia>;
}

export const DEMOS_HREF = '/design/demo';
export const DEMO_QUERY_PARAM = 'demo';

export const DEMOS_TITLE = 'Demos';
export const DEMOS_DESCRIPTION = 'Short videos of Mars Workbench in real use';
export const DEMOS_BACK_LABEL = 'Design Console';
export const DEMO_TABS_LABEL = 'Demos';

/** For a demo's length in minutes and seconds (0:34). */
export const SECONDS_PER_MINUTE = 60;

/** The player starts a video once this share of it is in the window. */
export const DEMO_IN_VIEW_RATIO = 0.5;

/**
 * The demos, newest first: the first is selected by default and its tab sits
 * on the left. Adding one:
 * .claude/rules/project/design-console.md › Adding a demo.
 */
export const DEMOS: Demo[] = [
  {
    // mars-video v1.1.0; the posters are the frame where the plan lands on
    // the board (24.6 s in)
    slug: 'plan-with-claude',
    title: 'Plan a week with Claude',
    description: [
      'Plan the week with Claude through the MCP tools',
      'Then work through today on the board',
    ],
    lengthSeconds: 34,
    caption:
      '*Product demo with real data, the Claude chat is translated into English and trimmed for speed',
    cuts: {
      [DemoCut.DESKTOP]: {
        video: '/demos/plan-with-claude/desktop.mp4',
        poster: '/demos/plan-with-claude/desktop-poster.webp',
        label:
          'Demo video: planning a week with Claude, on a laptop and a phone',
      },
      [DemoCut.MOBILE]: {
        video: '/demos/plan-with-claude/mobile.mp4',
        poster: '/demos/plan-with-claude/mobile-poster.webp',
        label: 'Demo video: planning a week with Claude, on a phone',
      },
    },
  },
];
