// Spec: design/specs/mcp.md
/**
 * The MCP endpoint end to end, minus HTTP and OAuth: JSON-RPC requests go
 * straight to the route handler, acting as MCP_DEV_USER_ID (local development
 * identity), through the tool schemas and services into the test database.
 */
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {prisma} from '@/lib/prisma';
import {MCP_SERVER_INSTRUCTIONS} from '@/mcp/prompts/serverInstructions';
import {DUMP_ENTRY_MAX_LENGTH} from '@/utils/dump';
import {PriorityQuadrant, TaskSize, TaskType} from '@/utils/enums';
import {
  createOneOff,
  createProjectWithSteps,
  createWeek,
  newHabit,
  newUserId,
} from '../../../../test/factories';
import {MOMENTS, NEXT_WEEK_KEY, freezeTime} from '../../../../test/time';
import {POST} from './route';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  vi.stubEnv('MCP_DEV_USER_ID', userId);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  freezeTime(MOMENTS.WEDNESDAY_NOON);
});

interface ToolResult {
  content: {type: string; text: string}[];
  structuredContent?: Record<string, never>;
  isError?: boolean;
}

/** Sends one JSON-RPC request; streamable HTTP may answer as an SSE event. */
const sendRpc = async (
  method: string,
  params: object,
  headers: Record<string, string> = {},
) => {
  const response = await POST(
    new Request('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...headers,
      },
      body: JSON.stringify({jsonrpc: '2.0', id: 1, method, params}),
    }),
  );
  const text = await response.text();
  const event = text.split('\n').find(line => line.startsWith('data: '));
  return {
    status: response.status,
    body: text ? JSON.parse(event ? event.slice('data: '.length) : text) : null,
  };
};

const callTool = async (name: string, toolArguments: object = {}) => {
  const {body} = await sendRpc('tools/call', {name, arguments: toolArguments});
  return body.result as ToolResult;
};

describe('tools/list', () => {
  it("is Claude's contract: names, schemas and descriptions", async () => {
    const {status, body} = await sendRpc('tools/list', {});
    expect(status).toBe(200);
    const tools = body.result.tools as {name: string}[];
    expect(tools.map(({name}) => name)).toEqual([
      'get_planning_guide_before_everything',
      'get_planning_context',
      'create_plan',
      'update_plan',
      'update_habit',
      'create_project',
      'update_project',
      'create_one_off_tasks',
      'update_one_off_tasks',
      'create_dump_entry',
    ]);
    // A change here changes what Claude sees: update the snapshot on purpose
    expect(tools).toMatchSnapshot();
  });

  // The server can't hold these limits, so what Claude is told is all there is
  it('mcp:R1 mcp:R20 tells Claude to write only what the user approved', async () => {
    const {body} = await sendRpc('tools/list', {});
    const tools = body.result.tools as {
      name: string;
      description: string;
      annotations: {readOnlyHint: boolean};
    }[];
    const writingTools = tools.filter(
      ({annotations}) => !annotations.readOnlyHint,
    );
    expect(writingTools).toHaveLength(8);
    for (const {name, description} of writingTools) {
      expect(description, name).toMatch(
        /only after you posted these exact changes .* clearly approved it/,
      );
    }
    const result = await callTool('get_planning_guide_before_everything');
    const {guide} = result.structuredContent!;
    expect(guide).toMatch(/Never write without the user's approval/);

    const dumpTool = tools.find(({name}) => name === 'create_dump_entry')!;
    for (const text of [dumpTool.description, guide]) {
      expect(text).toMatch(
        /only when the user clearly says to put something in their dump/,
      );
      expect(text).toMatch(/exact text/);
      expect(text).toMatch(/turn the speech into text first/);
    }
  });
});

describe('tools/call', () => {
  it('mcp:J1 mcp:J1-1 mcp:J1-2 mcp:J1-3 mcp:J1-4 mcp:J1-5 mcp:J1-6 mcp:A1 mcp:A2 mcp:A3 mcp:A4 mcp:A5 mcp:A6 mcp:A7 mcp:RES-1 mcp:RES-1-1 mcp:RES-1-2 mcp:RES-1-3 plans a first week', async () => {
    const guide = await callTool('get_planning_guide_before_everything');
    expect(guide.structuredContent).toEqual({guide: MCP_SERVER_INSTRUCTIONS});
    const before = await callTool('get_planning_context');
    expect(before.structuredContent).toMatchObject({
      activePlan: null,
      lastPlan: null,
    });

    const project = await callTool('create_project', {
      title: 'Spanish A2',
      steps: [{title: 'Unit 1', size: TaskSize.SMALL}],
    });
    expect(project.structuredContent).toMatchObject({
      project: {title: 'Spanish A2', steps: [{title: 'Unit 1'}]},
    });
    const {projectId, steps} = project.structuredContent!.project as {
      projectId: string;
      steps: {stepId: string}[];
    };

    const created = await callTool('create_plan', {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
      addProjectStepIds: [steps[0].stepId],
    });
    expect(created.structuredContent).toMatchObject({
      plan: {
        templates: [{title: 'Run', type: TaskType.DAILY}],
        projectSteps: [{title: 'Unit 1'}],
      },
    });
    const {planId, templates} = created.structuredContent!.plan as {
      planId: string;
      templates: {templateId: string}[];
    };

    const updated = await callTool('update_plan', {
      planId,
      description: 'Spanish week',
    });
    expect(updated.structuredContent).toMatchObject({
      plan: {
        planId,
        description: 'Spanish week',
        templates: [{title: 'Run'}],
      },
    });

    const habit = await callTool('update_habit', {
      templateId: templates[0].templateId,
      title: 'Morning run',
    });
    expect(habit.structuredContent).toMatchObject({
      habit: {title: 'Morning run', size: TaskSize.SMALL},
    });

    const renamed = await callTool('update_project', {
      projectId,
      title: 'Spanish A2 course',
    });
    expect(renamed.structuredContent).toMatchObject({
      project: {title: 'Spanish A2 course', steps: [{title: 'Unit 1'}]},
    });

    const context = await callTool('get_planning_context');
    expect(context.structuredContent).toMatchObject({
      activePlan: {
        planId,
        description: 'Spanish week',
        templates: [{title: 'Morning run'}],
      },
      projects: [{projectId, title: 'Spanish A2 course'}],
    });
    expect(await prisma.plan.count({where: {userId}})).toBe(1);
  });

  it("mcp:J2 mcp:J2-1 mcp:J2-2 mcp:J2-3 plans the next week from last week's plan", async () => {
    const {steps} = await createProjectWithSteps(userId, 'Spanish A2', [
      'Unit 1',
    ]);
    const passport = await createOneOff(userId, {title: 'Renew passport'});
    const {plan: lastPlan} = await createWeek(userId, {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
      addOneOffTaskIds: [passport.id],
      addProjectStepIds: [steps[0].id],
    });
    freezeTime(MOMENTS.NEXT_MONDAY_NOON);

    const guide = await callTool('get_planning_guide_before_everything');
    expect(guide.structuredContent).toEqual({guide: MCP_SERVER_INSTRUCTIONS});
    const before = await callTool('get_planning_context');
    expect(before.structuredContent).toMatchObject({
      activePlan: null,
      lastPlan: {planId: lastPlan.planId},
    });

    const unfinished = {
      oneOffTasks: [{title: 'Renew passport'}],
      projectSteps: [{title: 'Unit 1'}],
    };
    const created = await callTool('create_plan', {
      templates: [
        {
          templateId: lastPlan.templates[0].templateId,
          type: TaskType.DAILY,
          frequency: 1,
        },
      ],
    });
    expect(created.structuredContent).toMatchObject({
      plan: {
        periodKey: NEXT_WEEK_KEY,
        templates: [{title: 'Run'}],
        ...unfinished,
      },
    });

    const after = await callTool('get_planning_context');
    expect(after.structuredContent).toMatchObject({
      activePlan: {periodKey: NEXT_WEEK_KEY, ...unfinished},
      lastPlan: null,
    });
  });

  it('mcp:J3 mcp:J3-1 mcp:J3-2 mcp:J3-3 mcp:J3-4 mcp:A8 mcp:A9 keeps one-offs: create a batch, read the matrix, mark one done', async () => {
    await callTool('create_plan', {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
    const guide = await callTool('get_planning_guide_before_everything');
    expect(guide.structuredContent).toEqual({guide: MCP_SERVER_INSTRUCTIONS});
    const before = await callTool('get_planning_context');
    expect(before.structuredContent).toMatchObject({oneOffTasks: []});

    const created = await callTool('create_one_off_tasks', {
      tasks: [
        {
          title: 'Renew passport',
          size: TaskSize.SMALL,
          quadrant: PriorityQuadrant.SCHEDULE,
        },
        {
          title: 'Book dentist',
          size: TaskSize.EXTRA_SMALL,
          quadrant: PriorityQuadrant.DO_FIRST,
        },
      ],
    });
    expect(created.isError).toBeUndefined();
    const [passport, dentist] = created.structuredContent!.oneOffTasks as {
      taskId: string;
    }[];

    const done = await callTool('update_one_off_tasks', {
      completeTaskIds: [dentist.taskId],
    });
    expect(done.structuredContent).toMatchObject({
      completedTasks: [{taskId: dentist.taskId, state: 'DONE'}],
    });

    const context = await callTool('get_planning_context');
    expect(context.structuredContent).toMatchObject({
      activePlan: {
        oneOffTasks: [{taskId: dentist.taskId, status: 'DONE'}],
      },
      oneOffTasks: [{taskId: passport.taskId, state: 'UNTRACKED'}],
    });
  });

  it('mcp:A10 mcp:RES-1 mcp:RES-1-5 saves a dump entry as the user wrote it, trimmed, and returns it', async () => {
    const result = await callTool('create_dump_entry', {
      content: '  想换个工作\n也许先改简历  ',
    });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({
      entry: {content: '想换个工作\n也许先改简历'},
    });
    expect(
      await prisma.dumpEntry.findMany({
        where: {userId},
        select: {content: true, isProcessed: true},
      }),
    ).toEqual([{content: '想换个工作\n也许先改简历', isProcessed: false}]);
  });

  it('refuses an empty or too long dump entry and saves nothing', async () => {
    for (const content of ['   ', 'x'.repeat(DUMP_ENTRY_MAX_LENGTH + 1)]) {
      const result = await callTool('create_dump_entry', {content});
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/content/i);
    }
    expect(await prisma.dumpEntry.count({where: {userId}})).toBe(0);
  });

  it('mcp:R3 answers a planning error with isError and the reason', async () => {
    const planId = newUserId();
    const result = await callTool('update_plan', {
      planId,
      description: 'Nothing to update',
    });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/no active plan/i);
    expect(result.content[0].text).toContain(planId);
  });

  it('mcp:R2 rejects arguments that fail the schema before any service runs', async () => {
    const result = await callTool('create_project', {
      title: 'Spanish A2',
      steps: [{title: 'Unit 1', size: TaskSize.SMALL}, {title: ''}],
    });
    expect(result.isError).toBe(true);
    expect(await prisma.project.count({where: {userId}})).toBe(0);
  });
});

describe('subscriptions/listen', () => {
  /** How long the test waits for the server to close the stream on its own. */
  const LISTEN_CLOSE_WAIT_MS = 1_000;

  /** Reads the stream to its end: true when the server closed it before the wait ran out. */
  const isClosedByServer = async (response: Response) => {
    const reader = response.body!.getReader();
    let gaveUp = false;
    const giveUp = setTimeout(() => {
      gaveUp = true;
      void reader.cancel();
    }, LISTEN_CLOSE_WAIT_MS);
    while (!(await reader.read()).done);
    clearTimeout(giveUp);
    return !gaveUp;
  };

  // Vercel ends a request after 300 seconds, so a listen stream the server
  // holds open dies as a timeout error. The tool list only changes with a
  // deploy, so there is nothing to listen for: the server says so and closes.
  it('closes a stream that listens for tool list changes at once', async () => {
    const response = await POST(
      new Request('http://localhost:3000/api/mcp', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          'mcp-protocol-version': '2026-07-28',
          'mcp-method': 'subscriptions/listen',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'subscriptions/listen',
          params: {
            notifications: {toolsListChanged: true},
            _meta: {
              'io.modelcontextprotocol/protocolVersion': '2026-07-28',
              'io.modelcontextprotocol/clientCapabilities': {},
            },
          },
        }),
      }),
    );
    expect(response.status).toBe(200);

    expect(await isClosedByServer(response)).toBe(true);
  });
});

describe('authentication', () => {
  it('answers 401 to a bearer token that does not verify', async () => {
    const {status} = await sendRpc(
      'tools/list',
      {},
      {authorization: 'Bearer not-a-jwt'},
    );
    expect(status).toBe(401);
  });
});
