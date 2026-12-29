import {z} from 'zod';
import {
  getPlanByStatus,
  getPlanWithTemplates,
  createPlan as dalCreatePlan,
  updatePlan as dalUpdatePlan,
  updateLastSyncDate,
  updatePlanStatus,
} from '@/lib/db/plans';
import {
  createManyPlanTemplates,
  updatePlanTemplate,
} from '@/lib/db/planTemplates';
import {
  createManyTaskTemplates,
  createTaskTemplate,
  getOwnedTemplateIds,
  getTaskTemplates,
  updateTaskTemplate,
  type TaskTemplateItem,
} from '@/lib/db/taskTemplates';
import {
  countIncompleteTasksByTemplateId,
  createManyTasks,
  deleteIncompleteTasksByTemplateIds,
  getNonDoneAdhocTasks,
  carryOverOneOffs,
  unlinkTasksFromPlan,
} from '@/lib/db/tasks';
import {
  getPlanStepsByPlanId,
  getUnfinishedStepIdsByPlanId,
  linkProjectStepsToPlan,
  type PlanStepItem,
} from '@/lib/db/projects';
import {
  Prisma,
  PeriodType,
  PlanMode,
  TaskType,
  TaskStatus,
  PlanStatus,
} from '@/generated/prisma/client';
import {prisma} from '@/lib/prisma';
import {
  getTodayDate,
  getISOWeekKey,
  isPeriodCurrent,
  isWeekend,
} from '@/utils/dateUtils';
import {sizeToPoints} from '@/utils/sizeUtils';
import {applyTemplateChanges, diffPlanTemplates} from '@/utils/planUtils';
import {ensureSynced} from './syncService';
import type {PlanItem, PlanWithTemplates} from '@/lib/db/plans';
import type {TaskItem} from '@/lib/db/tasks';
import type {
  NewPlanEntry,
  PlanCreationContext,
  PlanEntry,
  PlanTemplateDiff,
  PlanTemplateInput,
} from '../types/plan';
import type {
  CreatePlanInput,
  CreateTemplateInput,
  UpdatePlanInput,
  UpdateTemplateInput,
} from '@/schemas';

/**
 * The update core's input: each list is the plan's full new selection — listed
 * steps link, listed one-offs stay (new ones are tracked by the caller), the
 * plan's other unfinished ones leave — and an omitted field is left untouched.
 */
type UpdatePlanData = Pick<UpdatePlanInput, 'description' | 'mode'> & {
  templates?: PlanTemplateInput[];
  adhocTaskIds?: string[];
  projectStepIds?: string[];
};

const uuidSchema = z.string().uuid();

/**
 * A plan references templates the user does not own (or that do not exist).
 * Thrown inside the plan transaction, so nothing is written; each entry point
 * maps it to its own error surface.
 */
export class TemplateNotFoundError extends Error {
  readonly templateIds: string[];

  constructor(templateIds: string[]) {
    super(`Template not found: ${templateIds.join(', ')}`);
    this.name = 'TemplateNotFoundError';
    this.templateIds = templateIds;
  }
}

/**
 * A plan write aimed at a plan that isn't this week's ACTIVE one (a form left
 * open across the week's end, an old plan's URL). Thrown before anything is
 * written; each entry point checks first to answer with its own error.
 */
export class PlanNotActiveError extends Error {
  constructor(planId: string) {
    super(`Plan is not this week's active plan: ${planId}`);
    this.name = 'PlanNotActiveError';
  }
}

/**
 * Throws TemplateNotFoundError unless every id is a template the user owns.
 * Malformed ids (e.g. an LLM-invented one) never reach the uuid column.
 */
async function assertTemplatesOwned(
  tx: Prisma.TransactionClient,
  userId: string,
  templateIds: string[],
) {
  const wellFormed = templateIds.filter(id => uuidSchema.safeParse(id).success);
  const owned = await getOwnedTemplateIds(userId, wellFormed, tx);
  const missing = templateIds.filter(id => !owned.has(id));
  if (missing.length > 0) throw new TemplateNotFoundError(missing);
}

async function generateTasksForTemplates(
  userId: string,
  planId: string,
  periodKey: string,
  templates: PlanTemplateInput[],
  today: Date,
  mode: PlanMode,
  tx?: Prisma.TransactionClient,
) {
  const taskData: Parameters<typeof createManyTasks>[0] = [];

  for (const {templateId, type, frequency} of templates) {
    // We need the template's title, description, and points for the Task record.
    // Scope the lookup to the user so a foreign templateId smuggled through the
    // form can't be used to generate tasks. This stays inside the transaction to
    // keep it consistent.
    const db = tx ?? prisma;
    const template = await db.taskTemplate.findFirst({
      where: {id: templateId, userId},
      select: {title: true, description: true, size: true},
    });
    if (!template) continue;

    switch (type) {
      case TaskType.WEEKLY:
        for (let i = 0; i < frequency; i++) {
          taskData.push({
            userId,
            planId,
            templateId,
            type,
            title: template.title,
            description: template.description ?? undefined,
            size: template.size,
            points: sizeToPoints(template.size),
            status: TaskStatus.BACKLOG,
            periodKey,
            instanceIndex: i,
          });
        }
        break;
      case TaskType.DAILY:
        if (mode === PlanMode.NORMAL && isWeekend(today)) break;
        for (let i = 0; i < frequency; i++) {
          taskData.push({
            userId,
            planId,
            templateId,
            type,
            title: template.title,
            description: template.description ?? undefined,
            size: template.size,
            points: sizeToPoints(template.size),
            status: TaskStatus.BACKLOG,
            forDate: today,
            instanceIndex: i,
          });
        }
        break;
      case TaskType.AD_HOC:
      case TaskType.PROJECT:
        // One-offs and project steps are created on demand, never generated
        break;
    }
  }

  if (taskData.length > 0) {
    await createManyTasks(taskData, tx);
  }
}

/**
 * The plan form's inputs: the user's templates, the plan it starts from (the
 * pending plan when creating, the plan itself when editing), and that plan's
 * one-offs and unfinished project steps.
 */
export interface PlanFormData {
  templates: TaskTemplateItem[];
  plan: PlanWithTemplates | null;
  adhocTasks: TaskItem[];
  projectSteps: PlanStepItem[];
}

/**
 * The new-plan form's inputs. Syncs first, so a direct landing after week
 * rollover sees the pending plan, whose templates, one-offs and unfinished
 * steps carry over, and creation isn't blocked by a stale ACTIVE plan.
 */
export async function fetchNewPlanForm(userId: string): Promise<PlanFormData> {
  await ensureSynced(userId);

  const [templates, pendingPlan, allAdhocTasks] = await Promise.all([
    getTaskTemplates(userId),
    getPlanByStatus(userId, PlanStatus.PENDING_UPDATE),
    getNonDoneAdhocTasks(userId),
  ]);
  if (!pendingPlan) {
    return {templates, plan: null, adhocTasks: [], projectSteps: []};
  }

  const [plan, projectSteps] = await Promise.all([
    getPlanWithTemplates(userId, pendingPlan.id),
    getPlanStepsByPlanId(userId, pendingPlan.id),
  ]);
  // Only the pending plan's one-offs are offered for carry-over; unassigned
  // ones reach the board from the matrix's Track This Week instead
  const adhocTasks = allAdhocTasks.filter(
    task => task.planId === pendingPlan.id,
  );
  return {templates, plan, adhocTasks, projectSteps};
}

/** The edit form always starts from its own plan. */
interface EditPlanFormData extends PlanFormData {
  plan: PlanWithTemplates;
}

/**
 * The edit-plan form's inputs, or null unless the plan is the user's ACTIVE
 * plan of this week. Only this plan's one-offs are editable here; this week's
 * unfinished steps come with it.
 */
export async function fetchEditPlanForm(
  userId: string,
  planId: string,
): Promise<EditPlanFormData | null> {
  const activePlan = await ensureSynced(userId);
  if (activePlan?.id !== planId) return null;

  const [plan, templates, allAdhocTasks, projectSteps] = await Promise.all([
    getPlanWithTemplates(userId, planId),
    getTaskTemplates(userId),
    getNonDoneAdhocTasks(userId),
    getPlanStepsByPlanId(userId, planId),
  ]);
  if (!plan) return null;

  const adhocTasks = allAdhocTasks.filter(task => task.planId === planId);
  return {templates, plan, adhocTasks, projectSteps};
}

/**
 * Guard reads shared by every plan-creation entry point (plan form, MCP) and
 * the MCP planning context. Syncs first, so an ACTIVE plan
 * from a finished week has already flipped to PENDING_UPDATE and does not block
 * creation. Runs before the transaction to keep connection hold time short.
 */
export async function getPlanCreationContext(
  userId: string,
): Promise<PlanCreationContext> {
  const activePlan = await ensureSynced(userId);
  const pendingPlan = await getPlanByStatus(userId, PlanStatus.PENDING_UPDATE);
  const today = getTodayDate();
  return {activePlan, pendingPlan, today, periodKey: getISOWeekKey(today)};
}

/**
 * The pending plan's non-done ad-hoc tasks: carried over to the new plan when
 * the caller has no explicit selection (MCP).
 */
export async function getCarryOverAdhocTaskIds(
  userId: string,
  pendingPlan: PlanItem | null,
): Promise<string[]> {
  if (!pendingPlan) return [];
  const adhoc = await getNonDoneAdhocTasks(userId);
  return adhoc
    .filter(task => task.planId === pendingPlan.id)
    .map(task => task.id);
}

/**
 * The pending plan's unfinished project steps: the candidates to carry over
 * (status kept) — the rest return to their projects at the same place.
 */
export async function getCarryOverProjectStepIds(
  userId: string,
  pendingPlan: PlanItem | null,
): Promise<string[]> {
  if (!pendingPlan) return [];
  return getUnfinishedStepIdsByPlanId(userId, pendingPlan.id);
}

/**
 * Core plan-creation steps, running inside a caller-provided transaction. Lets
 * other flows (e.g. createPlanFromEntries, which first creates new TaskTemplates)
 * compose plan creation into one atomic transaction. Guard reads (active plan,
 * pending plan) are the caller's responsibility — see getPlanCreationContext.
 * Throws TemplateNotFoundError when a template is not the user's.
 */
export async function createPlanInTx(
  tx: Prisma.TransactionClient,
  userId: string,
  params: {
    periodType: PeriodType;
    periodKey: string;
    description?: string;
    mode: PlanMode;
    templates: PlanTemplateInput[];
    adhocTaskIds?: string[];
    projectStepIds?: string[];
    pendingPlan: PlanItem | null;
  },
  today: Date,
): Promise<PlanItem> {
  const {
    periodType,
    periodKey,
    description,
    mode,
    templates,
    adhocTaskIds,
    projectStepIds,
    pendingPlan,
  } = params;

  await assertTemplatesOwned(
    tx,
    userId,
    templates.map(template => template.templateId),
  );

  const newPlan = await dalCreatePlan(
    userId,
    {periodType, periodKey, description, mode},
    tx,
  );
  if (templates.length > 0) {
    await createManyPlanTemplates(newPlan.id, templates, tx);
    await generateTasksForTemplates(
      userId,
      newPlan.id,
      newPlan.periodKey,
      templates,
      today,
      mode,
      tx,
    );
  }
  // Carry the selected one-offs and steps onto the new plan (status kept)
  if (pendingPlan) {
    await carryOverOneOffs(
      userId,
      adhocTaskIds ?? [],
      pendingPlan.id,
      newPlan.id,
      tx,
    );
  }
  await linkProjectStepsToPlan(
    userId,
    projectStepIds ?? [],
    pendingPlan?.id ?? null,
    newPlan.id,
    tx,
  );
  // Return what the pending plan didn't carry — one-offs to the matrix, steps
  // to their projects — then complete it
  if (pendingPlan) {
    await unlinkTasksFromPlan(
      userId,
      pendingPlan.id,
      TaskType.AD_HOC,
      adhocTaskIds ?? [],
      tx,
    );
    await unlinkTasksFromPlan(
      userId,
      pendingPlan.id,
      TaskType.PROJECT,
      projectStepIds ?? [],
      tx,
    );
    await updatePlanStatus(userId, pendingPlan.id, PlanStatus.COMPLETED, tx);
  }
  await updateLastSyncDate(userId, newPlan.id, today, tx);
  return newPlan;
}

/**
 * Resolve entries that mix existing templates (by id) and brand-new ones
 * (`templateId: null`) to template links, inside a caller-provided transaction:
 * batch-creates the new templates and zips their ids back in input order.
 * Shared by plan creation and plan patches that add new templates.
 */
export async function resolvePlanEntries(
  tx: Prisma.TransactionClient,
  userId: string,
  entries: PlanEntry[],
): Promise<PlanTemplateInput[]> {
  const newEntries = entries.filter(
    (entry): entry is NewPlanEntry => entry.templateId === null,
  );
  const createdIds = newEntries.length
    ? await createManyTaskTemplates(
        newEntries.map(entry => ({
          userId,
          title: entry.title,
          description: entry.description,
          size: entry.size,
        })),
        tx,
      )
    : [];

  // Zip freshly-created ids back to the null entries (input order preserved).
  let nextNew = 0;
  return entries.map(entry => ({
    templateId: entry.templateId ?? createdIds[nextNew++].id,
    type: entry.type,
    frequency: entry.frequency,
  }));
}

/**
 * Create a plan from template entries that mix existing templates (by id) and
 * brand-new ones (`templateId: null`), inside a caller-provided transaction.
 * Resolves the entries (creating the new templates), then runs the shared
 * plan-creation core — so new templates + plan are atomic. Used by the MCP
 * tools.
 */
export async function createPlanFromEntries(
  tx: Prisma.TransactionClient,
  userId: string,
  params: {
    entries: PlanEntry[];
    description?: string;
    mode: PlanMode;
    adhocTaskIds?: string[];
    projectStepIds?: string[];
    pendingPlan: PlanItem | null;
  },
  periodKey: string,
  today: Date,
): Promise<PlanItem> {
  const {
    entries,
    description,
    mode,
    adhocTaskIds,
    projectStepIds,
    pendingPlan,
  } = params;
  const templates = await resolvePlanEntries(tx, userId, entries);

  return createPlanInTx(
    tx,
    userId,
    {
      periodType: PeriodType.WEEKLY,
      periodKey,
      description,
      mode,
      templates,
      adhocTaskIds,
      projectStepIds,
      pendingPlan,
    },
    today,
  );
}

export async function createPlan(
  userId: string,
  data: CreatePlanInput,
): Promise<PlanItem | {error: 'activePlanExists'}> {
  const {
    periodType,
    description,
    mode,
    templates,
    adhocTaskIds,
    projectStepIds,
  } = data;

  const {activePlan, pendingPlan, today, periodKey} =
    await getPlanCreationContext(userId);
  if (activePlan) {
    return {error: 'activePlanExists'};
  }

  return prisma.$transaction(tx =>
    createPlanInTx(
      tx,
      userId,
      {
        periodType,
        periodKey,
        description,
        mode,
        templates,
        adhocTaskIds,
        projectStepIds,
        pendingPlan,
      },
      today,
    ),
  );
}

/**
 * Apply a plan update inside a caller-provided transaction: template links
 * (with task regeneration), ad-hoc links, project-step links, description and
 * mode — each only when present in `data`. Lets other flows (MCP, which first creates new
 * templates) compose the update into one atomic transaction. `ownedPlan` is the
 * caller's ownership gate: loading it authorizes every downstream mutation,
 * including the plan_templates rows (which have no user_id of their own).
 * Returns the applied template diff; throws TemplateNotFoundError when an
 * added template is not the user's.
 */
export async function updatePlanInTx(
  tx: Prisma.TransactionClient,
  userId: string,
  ownedPlan: PlanWithTemplates,
  data: UpdatePlanData,
  today: Date,
): Promise<PlanTemplateDiff> {
  const {description, mode, templates, adhocTaskIds, projectStepIds} = data;
  const planId = ownedPlan.id;
  if (
    ownedPlan.status !== PlanStatus.ACTIVE ||
    !isPeriodCurrent(ownedPlan.periodKey, today)
  ) {
    throw new PlanNotActiveError(planId);
  }
  const currentLinks = ownedPlan.planTemplates;
  const diff = diffPlanTemplates(currentLinks, templates ?? currentLinks);

  // Template changes
  if (templates !== undefined) {
    const {added, removed, modified} = diff;
    await assertTemplatesOwned(
      tx,
      userId,
      added.map(template => template.templateId),
    );

    const periodKey = getISOWeekKey(today);
    // Resolve effective mode: use new mode if changed, otherwise the owned plan's current mode
    const effectiveMode = mode ?? ownedPlan.mode;
    const linkByTemplateId = new Map(
      currentLinks.map(currentLink => [currentLink.templateId, currentLink]),
    );

    // Removed: delete BACKLOG/TODO/DOING tasks + remove PlanTemplate links
    if (removed.length > 0) {
      await deleteIncompleteTasksByTemplateIds(userId, planId, removed, tx);
      // plan_templates has no user_id; planId ownership was verified by the caller
      await tx.planTemplate.deleteMany({
        where: {planId, templateId: {in: removed}},
      });
    }

    // Modified: delete BACKLOG/TODO/DOING tasks, update PlanTemplate, regenerate
    for (const template of modified) {
      await deleteIncompleteTasksByTemplateIds(
        userId,
        planId,
        [template.templateId],
        tx,
      );
      const link = linkByTemplateId.get(template.templateId)!;
      await updatePlanTemplate(
        link.id,
        {type: template.type, frequency: template.frequency},
        tx,
      );
    }
    if (modified.length > 0) {
      await generateTasksForTemplates(
        userId,
        planId,
        periodKey,
        modified,
        today,
        effectiveMode,
        tx,
      );
    }

    // Added: create PlanTemplate links + generate instances
    if (added.length > 0) {
      await createManyPlanTemplates(planId, added, tx);
      await generateTasksForTemplates(
        userId,
        planId,
        periodKey,
        added,
        today,
        effectiveMode,
        tx,
      );
    }

    await updateLastSyncDate(userId, planId, today, tx);
  }

  // Ad-hoc task changes: the listed ones are already on the plan (new ones
  // are tracked by the caller); unlink the rest
  if (adhocTaskIds !== undefined) {
    await unlinkTasksFromPlan(
      userId,
      planId,
      TaskType.AD_HOC,
      adhocTaskIds,
      tx,
    );
  }

  // Project-step changes: link the selection, return the rest to their projects
  if (projectStepIds !== undefined) {
    await linkProjectStepsToPlan(userId, projectStepIds, planId, planId, tx);
    await unlinkTasksFromPlan(
      userId,
      planId,
      TaskType.PROJECT,
      projectStepIds,
      tx,
    );
  }

  if (description !== undefined || mode !== undefined) {
    await dalUpdatePlan(
      userId,
      planId,
      {
        // An empty description clears it
        ...(description !== undefined && {description: description || null}),
        ...(mode !== undefined && {mode}),
      },
      tx,
    );
  }

  return diff;
}

/**
 * The plan form's update, of this week's ACTIVE plan only. The form sends only
 * what the user changed: the habits selected, edited or removed, the one-offs
 * and steps let go. So the plan's selection is read here, at save time:
 * whatever else is on the week by now stays as it is — including what the
 * matrix, the Projects page or Claude put on it or changed while the form was
 * open.
 */
export async function updatePlan(
  userId: string,
  planId: string,
  input: UpdatePlanInput,
): Promise<{error: 'planNotActive'} | {diff: PlanTemplateDiff}> {
  const {
    description,
    mode,
    changedTemplates = [],
    removeTemplateIds = [],
    removeAdhocTaskIds = [],
    removeProjectStepIds = [],
  } = input;

  // Ownership + current-week gate: ensureSynced returns the user's own
  // current-week ACTIVE plan (a finished week's plan is flipped first)
  const activePlan = await ensureSynced(userId);
  const ownedPlan =
    activePlan?.id === planId
      ? await getPlanWithTemplates(userId, planId)
      : null;
  if (!ownedPlan) return {error: 'planNotActive'};

  const templates =
    changedTemplates.length > 0 || removeTemplateIds.length > 0
      ? applyTemplateChanges(ownedPlan.planTemplates, {
          changedTemplates,
          removeTemplateIds,
        })
      : undefined;
  const [adhocTaskIds, projectStepIds] = await Promise.all([
    removeAdhocTaskIds.length > 0
      ? getNonDoneAdhocTasks(userId).then(adhocTasks =>
          adhocTasks
            .filter(
              ({id, planId: taskPlanId}) =>
                taskPlanId === planId && !removeAdhocTaskIds.includes(id),
            )
            .map(({id}) => id),
        )
      : undefined,
    removeProjectStepIds.length > 0
      ? getUnfinishedStepIdsByPlanId(userId, planId).then(stepIds =>
          stepIds.filter(stepId => !removeProjectStepIds.includes(stepId)),
        )
      : undefined,
  ]);

  const today = getTodayDate();
  const diff = await prisma.$transaction(tx =>
    updatePlanInTx(
      tx,
      userId,
      ownedPlan,
      {description, mode, templates, adhocTaskIds, projectStepIds},
      today,
    ),
  );
  return {diff};
}

/** Create Task Template (plan form): a template to pick for any plan. */
export async function createTemplate(
  userId: string,
  input: CreateTemplateInput,
): Promise<TaskTemplateItem> {
  return createTaskTemplate(userId, input);
}

/**
 * Update Task Template (plan form): instances already generated keep their
 * title and size; ones generated from now on use the new values.
 */
export async function updateTemplate(
  userId: string,
  templateId: string,
  input: UpdateTemplateInput,
): Promise<{error: 'templateNotFound'} | {success: true}> {
  const {count} = await updateTaskTemplate(userId, templateId, input);
  return count > 0 ? {success: true} : {error: 'templateNotFound'};
}

/**
 * For the plan form's review: how many unfinished instances of each template
 * the save would delete, keyed by templateId (templates with none left out).
 */
export async function countIncompleteInstancesByTemplateId(
  userId: string,
  planId: string,
  templateIds: string[],
): Promise<Record<string, number>> {
  const counts = await countIncompleteTasksByTemplateId(
    userId,
    planId,
    templateIds,
  );
  return Object.fromEntries(counts);
}
