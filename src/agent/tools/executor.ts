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

    if (tool.inputSchema) {
      const result = tool.inputSchema.safeParse(input)
      if (!result.success) {
        const issues = result.error.issues
          .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
          .join('\n')
        return `Invalid input for ${toolName}:\n${issues}`
      }
      return tool.handler(result.data, { cwd })
    }

    return tool.handler(input, { cwd })
  }
}
