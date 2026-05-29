import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { ToolDefinition } from '../types'
import type { MCPServerConfig, MCPConnection, MCPToolShape } from './types'
import { adaptMCPTool } from './tool-adapter'

export class MCPClientManager {
  private connections: MCPConnection[] = []

  async connectAll(configs: MCPServerConfig[]): Promise<void> {
    for (const config of configs) {
      try {
        const transport = new StdioClientTransport({
          command: config.command,
          args: config.args,
          env: config.env,
        })

        const client = new Client(
          { name: 'tudi', version: '1.0.0' },
          { capabilities: {} },
        )

        await client.connect(transport)

        const { tools } = await client.listTools()
        const adapted = tools.map((t) =>
          adaptMCPTool(config.name, t as unknown as MCPToolShape, client)
        )

        this.connections.push({ config, client, tools: adapted })
      } catch (err: any) {
        // Log but don't crash — one failing server shouldn't block startup
        console.error(`[MCP] Failed to connect to "${config.name}": ${err.message ?? err}`)
      }
    }
  }

  getTools(): ToolDefinition[] {
    return this.connections.flatMap((c) => c.tools)
  }

  getToolNames(): string[] {
    return this.getTools().map((t) => t.def.function.name)
  }

  async disconnectAll(): Promise<void> {
    for (const conn of this.connections) {
      try {
        await conn.client.close()
      } catch {
        // ignore close errors
      }
    }
    this.connections = []
  }
}
