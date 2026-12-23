'use client';

import {useMemo} from 'react';
import {useSearchParams} from 'next/navigation';
import {useTranslations} from 'next-intl';
import {MapIcon, PlusIcon} from '@heroicons/react/24/outline';
import type {TaskItem} from '@/lib/db/tasks';
import type {ProjectsPageData} from '@/types/projects';
import {
  applyStepPatch,
  getNextStepNumber,
  groupStepsByProjectId,
  numberStepPath,
} from '@/utils/projectUtils';
import {
  archiveProjectAction,
  moveProjectStepAction,
  scheduleProjectStepAction,
  unarchiveProjectAction,
  unscheduleProjectStepAction,
} from '@/actions/projectActions';
import {useOptimisticTasks} from '@/hooks/useOptimisticTasks';
import {useWaitForFreshData} from '@/hooks/useWaitForFreshData';
import {useUrlModalState} from '@/components/ui/overlay/useUrlModalState';
import {EmptyState} from '@/components/ui/EmptyState';
import {cn} from '@/components/ui/cn';
import {ProjectDetail} from './project-detail/ProjectDetail';
import {ProjectList} from './project-list/ProjectList';
import {ProjectModal} from './project-modal/ProjectModal';
import {StepModal, type StepModalTarget} from './step-modal/StepModal';
import {
  ProjectsPageContext,
  type ProjectsPageContextValue,
} from './ProjectsPageContext';
import {getProjectHref, PROJECTS_HREF, PROJECTS_MODAL_KEYS} from './constants';

const NO_STEPS: TaskItem[] = [];

/**
 * The Projects page (/kanban/projects): the list beside the selected
 * project's path from md up, one of the two on mobile. Owns the page's
 * state — the steps as client state (+ This week, × and moves patch them
 * optimistically) — and every write, which its components reach through
 * ProjectsPageContext rather than callback props. The selected project is
 * the URL's `?project=`, and the open modal its `?modal=` (useUrlModalState),
 * both changed on the client: refresh keeps them, back steps through earlier
 * selections and closes a modal, and nothing waits on the server.
 */
export const ProjectsPage = ({
  projects,
  steps,
  activePlanId,
}: ProjectsPageData) => {
  const t = useTranslations('Projects');
  const projectParam = useSearchParams().get('project');
  const {
    localTasks: localSteps,
    runOptimisticTaskUpdate,
    runOptimisticTasksUpdate,
  } = useOptimisticTasks(steps);
  const {openModal, showModal, closeModal} =
    useUrlModalState(PROJECTS_MODAL_KEYS);
  const waitForFreshProjects = useWaitForFreshData(projects);

  const stepsByProjectId = useMemo(
    () => groupStepsByProjectId(localSteps),
    [localSteps],
  );
  const stepsOf = (projectId: string) =>
    stepsByProjectId.get(projectId) ?? NO_STEPS;

  const activeProjects = projects.filter(({isArchived}) => !isArchived);
  // Desktop falls back to the newest active project; mobile shows the
  // detail only when the URL names one
  const selectedProject =
    activeProjects.find(({id}) => id === projectParam) ?? activeProjects[0];
  const isDetailOpen =
    selectedProject !== undefined && selectedProject.id === projectParam;

  // Next's router follows pushState / replaceState without a request
  const showProject = (projectId: string) =>
    window.history.pushState(null, '', getProjectHref(projectId));
  const showProjectList = () =>
    window.history.pushState(null, '', PROJECTS_HREF);

  // The new project takes the modal's place in history, so back from it
  // returns to where New project was pressed, not to the modal
  const handleProjectSaved = (projectId: string) => {
    if (openModal?.kind === 'newProject') {
      window.history.replaceState(null, '', getProjectHref(projectId));
    }
  };

  // An archived project leaves the URL; the first active one takes over
  const handleArchived = () =>
    window.history.replaceState(null, '', PROJECTS_HREF);

  // Awaited by the banner and the archived row, so their buttons wait until
  // the saved list has landed and the project has moved
  const archiveProject = async (projectId: string) => {
    const freshProjectsArrived = waitForFreshProjects();
    const result = await archiveProjectAction(projectId);
    if (result.error) {
      console.error('Failed to archive project:', result.error);
      return;
    }
    await freshProjectsArrived;
    handleArchived();
  };

  const unarchiveProject = async (projectId: string) => {
    const freshProjectsArrived = waitForFreshProjects();
    const result = await unarchiveProjectAction(projectId);
    if (result.error) {
      console.error('Failed to unarchive project:', result.error);
      return;
    }
    await freshProjectsArrived;
    showProject(projectId);
  };

  const scheduleStep = (stepId: string) =>
    runOptimisticTaskUpdate(
      stepId,
      {planId: activePlanId},
      () => scheduleProjectStepAction(stepId),
      'Failed to schedule step:',
    );

  const takeStepBack = (stepId: string) =>
    runOptimisticTaskUpdate(
      stepId,
      {planId: null},
      () => unscheduleProjectStepAction(stepId),
      'Failed to take step off the week:',
    );

  // The path is renumbered by the same applyStepPatch the server runs, so the
  // optimistic numbers are the ones that land
  function moveStep(stepId: string, beforeStepId: string | undefined) {
    if (!selectedProject) return;
    const {path} = applyStepPatch(stepsOf(selectedProject.id), {
      addSteps: [],
      moveSteps: [{stepId, beforeStepId}],
      updateStepIds: [],
      removeStepIds: [],
      completeStepIds: [],
    });
    const {numberByStepId} = numberStepPath(path);
    runOptimisticTasksUpdate(
      Object.fromEntries(
        [...numberByStepId].map(([pathStepId, number]) => [
          pathStepId,
          {instanceIndex: number},
        ]),
      ),
      () => moveProjectStepAction(selectedProject.id, {stepId, beforeStepId}),
      'Failed to move step:',
    );
  }

  const openNewProject = () => showModal('newProject', {});

  const pageContext: ProjectsPageContextValue = {
    activePlanId,
    showProject,
    showProjectList,
    openNewProject,
    openEditProject: projectId => showModal('editProject', {projectId}),
    openAddStep: projectId => showModal('addStep', {projectId}),
    openEditStep: stepId => showModal('editStep', {stepId}),
    scheduleStep,
    takeStepBack,
    moveStep,
    archiveProject,
    unarchiveProject,
  };

  const renderHeader = () => (
    <div className="flex flex-shrink-0 items-center gap-4 border-b border-base-content/10 px-4 py-3 md:px-5 md:py-4">
      <h1 className="fx-display text-[22px] font-bold md:text-xl">
        {t('title')}
      </h1>
      {/* An empty page has one way in: its own New project */}
      {projects.length > 0 && (
        <button
          type="button"
          onClick={openNewProject}
          className="btn btn-primary btn-sm ml-auto max-md:hidden"
        >
          <PlusIcon className="size-4" />
          {t('newProject')}
        </button>
      )}
    </div>
  );

  // The board's empty state, filling the page under the header
  const renderNoProjects = () => (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex min-h-full flex-col items-center justify-center p-10">
        <EmptyState
          icon={<MapIcon className="size-20 text-base-content/15" />}
          title={t('Empty.title')}
          description={t('Empty.description')}
          action={
            <>
              <button
                type="button"
                onClick={openNewProject}
                className="btn btn-primary fx-glow mt-2"
              >
                <PlusIcon className="size-5" />
                {t('newProject')}
              </button>
              <span className="fx-num text-[11px] text-base-content/50">
                {t('Empty.claudeHint')}
              </span>
            </>
          }
        />
      </div>
    </div>
  );

  const renderNoActiveProjects = () => (
    <div className="p-3.5 md:p-[22px]">
      <EmptyState
        variant="inline"
        icon={<MapIcon className="size-4" />}
        title={t('Empty.noActiveTitle')}
        description={t('Empty.noActiveDescription')}
        action={
          <button
            type="button"
            onClick={openNewProject}
            className="btn btn-primary btn-sm"
          >
            <PlusIcon className="size-4" />
            {t('newProject')}
          </button>
        }
      />
    </div>
  );

  const renderDetail = () => {
    if (!selectedProject) return renderNoActiveProjects();
    const {id: projectId} = selectedProject;
    return (
      <ProjectDetail
        // A new project starts from a fresh pane (no carried drag state)
        key={projectId}
        project={selectedProject}
        steps={stepsOf(projectId)}
      />
    );
  };

  // Each pane scrolls on its own: the detail must be the step list's only
  // scroll parent (a Droppable supports one)
  const renderPanes = () => (
    <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[320px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto md:border-r md:border-base-content/10',
          isDetailOpen && 'max-md:hidden',
        )}
      >
        <ProjectList
          projects={projects}
          stepsByProjectId={stepsByProjectId}
          selectedProjectId={selectedProject?.id}
        />
      </div>
      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto',
          !isDetailOpen && 'max-md:hidden',
        )}
      >
        {renderDetail()}
      </div>
    </div>
  );

  const renderProjectModal = () => {
    const editedProject =
      openModal?.kind === 'editProject'
        ? projects.find(({id}) => id === openModal.params.projectId)
        : undefined;
    return (
      <ProjectModal
        isOpen={openModal?.kind === 'newProject' || editedProject !== undefined}
        mode={editedProject ? 'edit' : 'create'}
        project={editedProject}
        freshData={projects}
        onClose={closeModal}
        onSaved={handleProjectSaved}
        onArchived={handleArchived}
      />
    );
  };

  const getStepModalTarget = (): StepModalTarget | null => {
    switch (openModal?.kind) {
      case 'addStep': {
        // An archived project takes no new steps, whatever the URL says
        const project = activeProjects.find(
          ({id}) => id === openModal.params.projectId,
        );
        if (!project) return null;
        return {
          mode: 'add',
          project: {id: project.id, title: project.title},
          stepNumber: getNextStepNumber(stepsOf(project.id)),
        };
      }
      case 'editStep': {
        const step = localSteps.find(({id}) => id === openModal.params.stepId);
        const project = projects.find(({id}) => id === step?.projectId);
        if (!step || !project) return null;
        return {
          mode: 'edit',
          project: {id: project.id, title: project.title},
          stepNumber: step.instanceIndex,
          step,
        };
      }
      default:
        return null;
    }
  };

  return (
    <ProjectsPageContext value={pageContext}>
      <div className="flex h-full flex-col">
        {renderHeader()}
        {projects.length === 0 ? renderNoProjects() : renderPanes()}
        {renderProjectModal()}
        <StepModal
          target={getStepModalTarget()}
          freshData={steps}
          onClose={closeModal}
          onSaved={closeModal}
        />
      </div>
    </ProjectsPageContext>
  );
};
