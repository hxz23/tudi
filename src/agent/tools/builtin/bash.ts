import { z } from 'zod'
import { execSync } from 'node:child_process'
import { buildTool } from '../builder'

const bashSchema = z.object({
  command: z.string().min(1).describe('要执行的 shell 命令'),
  timeout: z.number().int().positive().optional().describe('超时时间（毫秒），默认 30000'),
})

export const BashTool = buildTool({
  name: 'Bash',
  description: '在终端执行 shell 命令并返回输出。用于运行构建、测试、git 等命令。',
  parameters: {
    command: { type: 'string', description: '要执行的 shell 命令' },
    timeout: { type: 'number', description: '超时时间（毫秒），默认 30000' },
  },
  required: ['command'],
  inputSchema: bashSchema,
  destructive: true,

  async handler(input, ctx) {
    const timeout = input.timeout ?? 30000
    try {
      const output = execSync(input.command, {
        cwd: ctx.cwd,
        timeout,
        encoding: 'utf-8',
        maxBuffer: 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      return output.trim() || '(no output)'
    } catch (err: any) {
      const stderr = err.stderr?.trim()
      const msg = stderr ? stderr : err.message
      return `Command failed (exit code ${err.status ?? 1}):\n${msg}`
    }
  },
})
