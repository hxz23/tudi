import type { z } from 'zod'
import type { ToolDef } from '../../deepseek/client'
import type { ToolDefinition } from './types'
import type { ToolContext } from './context'

interface BuildToolOptions<TInput> {
  name: string
  description: string
  parameters: Record<string, unknown>
  required?: string[]
  inputSchema?: z.ZodType<TInput>
  handler: (input: TInput, ctx: ToolContext) => Promise<string>
  readonly?: boolean
  destructive?: boolean
  enabled?: () => boolean
  allowedInPlanMode?: boolean
}

export function buildTool<TInput>(opts: BuildToolOptions<TInput>): ToolDefinition<TInput> {
  const def: ToolDef = {
    type: 'function',
    function: {
      name: opts.name,
      description: opts.description,
      parameters: {
        type: 'object',
        properties: opts.parameters,
        ...(opts.required?.length ? { required: opts.required } : {}),
      },
    },
  }

  return {
    def,
    handler: opts.handler,
    inputSchema: opts.inputSchema,
    readonly: opts.readonly ?? false,
    destructive: opts.destructive ?? false,
    enabled: opts.enabled ?? (() => true),
    allowedInPlanMode: opts.allowedInPlanMode ?? false,
  }
}
