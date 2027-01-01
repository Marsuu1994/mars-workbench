// Descriptions of the Mars Workbench MCP tools, read by the model next to the
// guide. LLM-facing — never translated.

import {ONE_OFF_BATCH_LIMIT} from '@/utils/oneOffUtils';
import {PROJECT_STEP_LIMIT} from '@/utils/projectUtils';

// Every tool but the guide opens with this: claude.ai hands the model no
// server instructions, so the guide is a tool the model has to call.
const READ_GUIDE_FIRST =
  "If you haven't read get_planning_guide_before_everything in this conversation, or no longer have it, call it first. ";

// Every tool that writes says this next. The server can't see the conversation,
// so it can't check the approval itself.
const REVIEW_BEFORE_WRITE =
  "This writes data: call it only after you posted these exact changes as a review list and the user's latest message clearly approved it. Their request, however detailed, is not an approval. ";

export const TOOL_DESCRIPTIONS = {
  GET_PLANNING_GUIDE_BEFORE_EVERYTHING:
    'How planning works in Mars Workbench: the rules, the three kinds of work (habits, projects, one-offs), how to plan a week, how to start something new, how to change a project, how to keep one-offs, how to save to the dump, the review list to post before every write, and what each write changes. Call this before anything else in a conversation, and again if you no longer have it.',
  GET_PLANNING_CONTEXT:
    READ_GUIDE_FIRST +
    "Read what you need to plan the user's week, habits and projects in Mars Workbench: today's date and week; this week's active plan (its habits with type, frequency and progress so far, plus the one-off tasks and project steps on it); last week's finished plan with per-habit completion stats, its project steps and one-off tasks (done, and unfinished ones that can carry over); the user's habits (templates); their projects, each with its goal, progress and whole path of steps; and their unfinished one-off tasks on the priority matrix, each with its quadrant and whether it is on this week, last week or no week. Call it before you propose or change anything — the ids the other tools take come from here.",
  CREATE_PLAN:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    "Create this week's plan — only when get_planning_context shows no activePlan. Run existing habits by templateId in `templates`, add brand-new ones in `newTemplates`, put UNTRACKED one-off tasks on the week with `addOneOffTaskIds` and UPCOMING project steps with `addProjectStepIds`. Completes lastPlan and moves its unfinished one-off tasks and project steps into the new plan (all of them by default). Task instances and steps land in the user's backlog; added one-offs in their to-do.",
  UPDATE_PLAN:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    "Change this week's active plan (activePlan.planId from get_planning_context); only what you pass changes. Removing a habit, or changing its type or frequency, deletes that habit's unfinished task instances (backlog, to-do) and regenerates them in the backlog; completed tasks are never touched. `addOneOffTaskIds` puts UNTRACKED one-off tasks in the user's to-do; `removeOneOffTaskIds` sends one-offs back to the priority matrix. `addProjectStepIds` puts UPCOMING project steps in the backlog; `removeProjectStepIds` sends steps back to their project.",
  UPDATE_HABIT:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    'Change a habit (templateId from get_planning_context): its title, description or size; only what you pass changes. It applies to task instances generated from now on; ones already generated keep their old title and size. How often it runs this week is set with update_plan instead.',
  CREATE_PROJECT:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    `Create a project: a goal reached through a finite, ordered path of steps, such as a course or a book (repeating work with no end is a habit instead). Give its title, an optional goal and its steps in order, each with a title, a size and an optional description; aim for 10 steps or fewer, at most ${PROJECT_STEP_LIMIT}. Check get_planning_context's projects first so you don't create a second one for the same goal. Returns the project with every step's stepId, in order. Schedules nothing: put steps on the week afterwards with update_plan or create_plan.`,
  UPDATE_PROJECT:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    "Change a project (projectId and stepIds from get_planning_context); only what you pass changes. Rename it or change its goal; add steps (at the end, or before a given step); edit, move or remove steps that aren't done; mark steps done (completeStepIds); archive or unarchive it. Done is final — the user can't undo it — so pass only the steps the user said are done. A step done while on no week counts toward this week's active plan, if there is one. When an unfinished step already covers the work, edit it instead of adding steps beside it. To split a step, edit it into the first part and add the rest right after it with beforeStepId. Done steps are locked, and steps keep their order unless the user asks. Removing a step deletes it for good, which is not marking it done — when the user's word could mean either, ask — and takes it off the board if it is on this week. Archiving takes every unfinished step off the week — archive only when the user asks.",
  CREATE_ONE_OFF_TASKS:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    `Add one or more one-off tasks to the user's priority matrix — single tasks with nothing behind them (a finite list toward one goal is a project; repeating work is a habit). Give each a title, a size, a quadrant and an optional description; up to ${ONE_OFF_BATCH_LIMIT} per call. Check get_planning_context's oneOffTasks first so you don't add one twice. They land on no week; put one on this week with addOneOffTaskIds in create_plan or update_plan. Returns each task with its taskId, in order.`,
  UPDATE_ONE_OFF_TASKS:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    "Mark the user's one-off tasks done (completeTaskIds) or move them to another quadrant (reprioritizeTasks), by taskId from get_planning_context; unfinished tasks only. Done is final — the user can't undo it — so pass only the tasks the user said are done. A task done while on no week counts toward this week's active plan, if there is one. It never puts a task on a week or takes one off: that is update_plan's addOneOffTaskIds and removeOneOffTaskIds.",
  CREATE_DUMP_ENTRY:
    READ_GUIDE_FIRST +
    REVIEW_BEFORE_WRITE +
    "Save one entry to the user's dump, their page of plain-text notes in Mars Workbench — only when the user clearly says to put something in their dump. Pass their own words; if they spoke, turn the speech into text first. Show the user the exact text and wait for their yes, then save it, then reply that it is in their dump. An entry can't be edited or deleted once saved. Needs no get_planning_context.",
};
