import type { Client } from '@modelcontextprotocol/sdk/client/index.js'
import type { ToolDefinition } from '../types'

export interface MCPServerConfig {
  name: string
  command: string
  args?: string[]
  env?: Record<string, string>
}

export interface MCPToolShape {
  name: string
  description?: string
  inputSchema: {
    type: 'object'
    properties?: Record<string, unknown>
    required?: string[]
  }
}

export interface MCPConnection {
  config: MCPServerConfig
  client: Client
  tools: ToolDefinition[]
}
