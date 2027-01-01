import type {McpServer} from '@modelcontextprotocol/server';
import {dumpEntrySpecSchema} from '@/schemas';
import {captureDumpEntry} from '@/services/dumpService';
import {runTool} from '../middleware/runTool';
import {TOOL_DESCRIPTIONS} from '../prompts/toolDescriptions';

export const registerCreateDumpEntryTool = (server: McpServer) => {
  server.registerTool(
    'create_dump_entry',
    {
      title: 'Create dump entry',
      description: TOOL_DESCRIPTIONS.CREATE_DUMP_ENTRY,
      inputSchema: dumpEntrySpecSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({content}, context) =>
      runTool(context, async userId => ({
        entry: await captureDumpEntry(userId, content),
      })),
  );
};
