import type { ToolDef } from '../../deepseek/client'
import type { ToolContext } from './context'

export interface ToolDefinition<TInput = any> {
  def: ToolDef
  handler: (input: TInput, ctx: ToolContext) => Promise<string>

  readonly?: boolean
  destructive?: boolean
  enabled?: () => boolean
  allowedInPlanMode?: boolean
}
