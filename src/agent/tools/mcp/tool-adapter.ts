import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import type { ToolDefinition } from '../types'
import type { MCPToolShape } from './types'
import { buildTool } from '../builder'

function extractText(result: any): string {
  // MCP result может быть { content: [...] } или { toolResult: { content: [...] } }
  const content: Array<{ type: string; text?: string }> =
    result.content ?? result.toolResult?.content ?? []

  const texts = content
    .filter((c) => c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text!)

  const prefix = result.isError ? '(MCP tool error)\n' : ''
  return prefix + (texts.length > 0 ? texts.join('\n') : '(no text content)')
}

export function adaptMCPTool(serverName: string, tool: MCPToolShape, client: Client): ToolDefinition {
  const name = `mcp__${serverName}__${tool.name}`

  return buildTool({
    name,
    description: tool.description ?? `MCP tool from ${serverName}: ${tool.name}`,
    parameters: (tool.inputSchema.properties as Record<string, unknown>) ?? {},
    required: tool.inputSchema.required as string[] | undefined,
    readonly: true,

    async handler(input) {
      try {
        const result = await client.callTool(
          { name: tool.name, arguments: input as Record<string, unknown> },
          undefined,
          { timeout: 60_000 },
        )
        return extractText(result)
      } catch (err: any) {
        return `MCP tool error: ${err.message ?? String(err)}`
      }
    },
  })
}
