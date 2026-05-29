import type { ToolDef } from '../../deepseek/client'
import type { ToolDefinition } from './types'

export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>()

  register(tool: ToolDefinition): this {
    this.tools.set(tool.def.function.name, tool)
    return this
  }

  registerAll(tools: ToolDefinition[]): this {
    for (const t of tools) this.register(t)
    return this
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name)
  }

  getAll(): ToolDefinition[] {
    return [...this.tools.values()]
  }

  getToolDefs(options?: { readOnly?: boolean; allowedInPlanMode?: boolean }): ToolDef[] {
    let tools = this.getAll().filter((t) => t.enabled?.() ?? true)

    if (options?.readOnly) {
      tools = tools.filter((t) => t.readonly ?? false)
    }

    if (options?.allowedInPlanMode !== undefined) {
      tools = tools.filter((t) => (t.allowedInPlanMode ?? false) === options.allowedInPlanMode)
    }

    return tools.map((t) => t.def)
  }

  getToolNames(): string[] {
    return [...this.tools.keys()]
  }

  isDestructive(name: string): boolean {
    return this.tools.get(name)?.destructive ?? false
  }

  isReadOnly(name: string): boolean {
    return this.tools.get(name)?.readonly ?? false
  }
}
