import type { ToolRegistry } from './registry'

export function executeTool(registry: ToolRegistry) {
  return async (toolName: string, toolInput: string, cwd: string): Promise<string> => {
    const tool = registry.get(toolName)
    if (!tool) {
      return `Error: Unknown tool "${toolName}". Available: ${registry.getToolNames().join(', ')}`
    }

    let input: any
    try {
      input = JSON.parse(toolInput)
    } catch {
      return `Error: Failed to parse tool input JSON: ${toolInput}`
    }

    return tool.handler(input, { cwd })
  }
}
