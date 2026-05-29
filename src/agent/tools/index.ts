import { ToolRegistry } from './registry'
import { ReadTool } from './builtin/read'
import { WriteTool } from './builtin/write'
import { EditTool } from './builtin/edit'
import { BashTool } from './builtin/bash'
import { GlobTool } from './builtin/glob'
import { ListFilesTool } from './builtin/listFiles'
import { WebSearchTool } from './builtin/webSearch'
import { buildSkillTool } from './skill-tool'
import type { SkillRegistry } from './skill'

export function createToolRegistry(skillRegistry?: SkillRegistry): ToolRegistry {
  const registry = new ToolRegistry()
  registry.registerAll([ReadTool, WriteTool, EditTool, BashTool, GlobTool, ListFilesTool, WebSearchTool])

  if (skillRegistry && skillRegistry.size > 0) {
    registry.register(buildSkillTool(skillRegistry))
  }

  return registry
}

export { ToolRegistry } from './registry'
export type { ToolDefinition } from './types'
export type { ToolContext } from './context'
export { buildTool } from './builder'
export { executeTool } from './executor'
export { SkillRegistry } from './skill'
export type { Skill } from './skill-types'
