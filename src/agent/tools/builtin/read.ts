import { z } from 'zod'
import { readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolvePath } from './utils'
import { buildTool } from '../builder'

const readSchema = z.object({
  path: z.string().describe('文件的绝对路径或相对于 cwd 的路径'),
  offset: z.number().int().positive().optional().describe('起始行号（从 1 开始）'),
  limit: z.number().int().positive().optional().describe('读取的最大行数，默认 2000'),
})

export const ReadTool = buildTool({
  name: 'Read',
  description: '读取文件内容。返回带行号的文本。',
  parameters: {
    path: { type: 'string', description: '文件的绝对路径或相对于 cwd 的路径' },
    offset: { type: 'number', description: '起始行号（从 1 开始），用于读取大文件的部分内容' },
    limit: { type: 'number', description: '读取的最大行数，默认 2000' },
  },
  required: ['path'],
  inputSchema: readSchema,
  readonly: true,
  allowedInPlanMode: true,

  async handler(input, ctx) {
    const filePath = resolvePath(input.path, ctx.cwd)
    if (!existsSync(filePath)) return `Error: File not found: ${filePath}`

    const content = await readFile(filePath, 'utf-8')
    const lines = content.split('\n')
    const start = (input.offset ?? 1) - 1
    const end = input.limit ? start + input.limit : lines.length
    const sliced = lines.slice(start, end)

    const numbered = sliced
      .map((line, i) => `${String(start + i + 1).padStart(4)}  ${line}`)
      .join('\n')

    const s = await stat(filePath)
    const totalLines = lines.length
    const range = input.offset || input.limit
      ? ` (lines ${start + 1}-${Math.min(end, totalLines)} of ${totalLines})`
      : ''

    return `File: ${filePath} (${s.size} bytes)${range}\n\n${numbered}`
  },
})
