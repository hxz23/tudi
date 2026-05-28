import { ToolRegistry } from './registry'
import { ReadTool } from './builtin/read'
import { WriteTool } from './builtin/write'
import { EditTool } from './builtin/edit'
import { BashTool } from './builtin/bash'
import { GlobTool } from './builtin/glob'
import { ListFilesTool } from './builtin/listFiles'

export function createToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry()
  registry.registerAll([ReadTool, WriteTool, EditTool, BashTool, GlobTool, ListFilesTool])
  return registry
}

export { ToolRegistry } from './registry'
export type { ToolDefinition } from './types'
export type { ToolContext } from './context'
export { buildTool } from './builder'
export { executeTool } from './executor'
