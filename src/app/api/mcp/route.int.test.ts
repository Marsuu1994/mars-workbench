// Spec: design/specs/auth.md
/**
 * The MCP endpoint end to end, minus HTTP and OAuth: JSON-RPC requests go
 * straight to the route handler, acting as MCP_DEV_USER_ID (local development
 * identity), through the tool schemas and services into the test database.
 */
import {beforeEach, describe, expect, it, onTestFinished, vi} from 'vitest';
import {prisma} from '@/lib/prisma';
import {DUMP_ENTRY_MAX_LENGTH} from '@/utils/dump';
import {PriorityQuadrant, TaskSize, TaskType} from '@/utils/enums';
import {newHabit, newUserId} from '../../../../test/factories';
import {MOMENTS, freezeTime} from '../../../../test/time';
import {getStatelessClient} from '@/lib/supabase/stateless';
import {getAuthorizationServerUrl} from '@/mcp/middleware/auth';
import {POST} from './route';

let userId: string;

beforeEach(() => {
  userId = newUserId();
  vi.stubEnv('MCP_DEV_USER_ID', userId);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY', 'publishable');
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
    whereToConnect: response.headers.get('www-authenticate'),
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
});

describe('tools/call', () => {
  it('reads the planning guide', async () => {
    const result = await callTool('get_planning_guide_before_everything');
    expect(result.isError).toBeUndefined();
    expect(result.content[0].text.length).toBeGreaterThan(0);
  });

  it('plans a week: project, plan, update, habit — then reads it back', async () => {
    const project = await callTool('create_project', {
      title: 'Spanish A2',
      steps: [{title: 'Unit 1', size: TaskSize.SMALL}],
    });
    const {projectId, steps} = project.structuredContent!.project as {
      projectId: string;
      steps: {stepId: string}[];
    };

    const created = await callTool('create_plan', {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
      addProjectStepIds: [steps[0].stepId],
    });
    expect(created.isError).toBeUndefined();
    const {planId, templates} = created.structuredContent!.plan as {
      planId: string;
      templates: {templateId: string}[];
    };

    const updated = await callTool('update_plan', {
      planId,
      description: 'Spanish week',
    });
    expect(updated.isError).toBeUndefined();

    const habit = await callTool('update_habit', {
      templateId: templates[0].templateId,
      title: 'Morning run',
    });
    expect(habit.structuredContent).toMatchObject({
      habit: {title: 'Morning run'},
    });

    const renamed = await callTool('update_project', {
      projectId,
      title: 'Spanish A2 course',
    });
    expect(renamed.isError).toBeUndefined();

    const context = await callTool('get_planning_context');
    expect(context.structuredContent).toMatchObject({
      activePlan: {planId, description: 'Spanish week'},
      projects: [{projectId, title: 'Spanish A2 course'}],
    });
    expect(await prisma.plan.count({where: {userId}})).toBe(1);
  });

  it('keeps one-offs: create a batch, read the matrix, mark one done', async () => {
    await callTool('create_plan', {
      newTemplates: [newHabit('Run', TaskType.DAILY)],
    });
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

  it('saves a dump entry as the user wrote it, trimmed, and returns it', async () => {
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

  it('answers a planning error with isError and the reason', async () => {
    const result = await callTool('update_plan', {
      planId: newUserId(),
      description: 'Nothing to update',
    });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/no active plan/i);
  });

  it('rejects arguments that fail the schema before any service runs', async () => {
    const result = await callTool('create_project', {title: ''});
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
  it('auth:R5 auth:R5-2 refuses a token that does not verify, and says where to connect', async () => {
    const {status, whereToConnect} = await sendRpc(
      'tools/list',
      {},
      {authorization: 'Bearer not-a-jwt'},
    );
    expect(status).toBe(401);
    expect(whereToConnect).toContain(
      'http://localhost:3000/.well-known/oauth-protected-resource/api/mcp',
    );
  });

  it('auth:R6 a client with no scopes writes as the user who allowed it', async () => {
    const allowingUserId = newUserId();
    const getClaims = vi
      .spyOn(getStatelessClient().auth, 'getClaims')
      .mockResolvedValue({
        data: {
          claims: {
            iss: getAuthorizationServerUrl(),
            sub: allowingUserId,
            client_id: 'claude',
            exp: Math.floor(Date.now() / 1000) + 60,
          },
        },
        error: null,
      } as unknown as Awaited<
        ReturnType<ReturnType<typeof getStatelessClient>['auth']['getClaims']>
      >);
    onTestFinished(() => getClaims.mockRestore());

    const {status, body} = await sendRpc(
      'tools/call',
      {
        name: 'create_one_off_tasks',
        arguments: {
          tasks: [
            {
              title: 'Renew passport',
              size: TaskSize.SMALL,
              quadrant: PriorityQuadrant.SCHEDULE,
            },
          ],
        },
      },
      {authorization: 'Bearer token'},
    );

    expect(status).toBe(200);
    expect(body.result.isError).toBeUndefined();
    const userIds = [allowingUserId, userId];
    const written = await prisma.task.findMany({
      where: {userId: {in: userIds}},
    });
    expect(written.map(task => task.userId)).toEqual([allowingUserId]);
  });
});
