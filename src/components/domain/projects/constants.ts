/* Projects page constants. Style tokens are literal classes only —
   Tailwind can't see interpolated names. */

/** A quiet outlined button (Edit, Unarchive, Add step): hairline at rest,
    primary on hover. */
export const OUTLINE_BUTTON =
  'btn border-base-content/15 bg-transparent shadow-none hover:border-primary hover:bg-transparent hover:text-primary';

/** A step row's small text action (+ This week, ×). */
export const ROW_ACTION_BUTTON =
  'fx-outline-button h-6 gap-1 px-2 fx-num text-[10.5px] font-semibold';

/** A step row's ✎. */
export const ROW_ICON_BUTTON = 'fx-outline-button h-6 w-[26px]';

/** The detail's one drop zone: the open steps. */
export const STEP_LIST_DROPPABLE_ID = 'project-steps';

export const PROJECTS_HREF = '/kanban/projects';
export const CREATE_PLAN_HREF = '/kanban/plans/new';

/** A project selected: the list route with `?project=`, changed on the
    client (history.pushState) so Next's router follows without a request. */
export const getProjectHref = (projectId: string) =>
  `${PROJECTS_HREF}?project=${projectId}`;
