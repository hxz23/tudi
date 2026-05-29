import { z } from 'zod'
import { writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { resolvePath } from './utils'
import { buildTool } from '../builder'

const writeSchema = z.object({
  path: z.string().min(1).describe('文件路径'),
  content: z.string().describe('要写入的内容'),
})

export const WriteTool = buildTool({
  name: 'Write',
  description: '将内容写入文件。如果文件已存在则覆盖。会自动创建父目录。',
  parameters: {
    path: { type: 'string', description: '文件路径' },
    content: { type: 'string', description: '要写入的内容' },
  },
  required: ['path', 'content'],
  inputSchema: writeSchema,

  async handler(input, ctx) {
    const filePath = resolvePath(input.path, ctx.cwd)
    const dir = dirname(filePath)
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true })
    }
    await writeFile(filePath, input.content, 'utf-8')
    return `Successfully wrote ${Buffer.byteLength(input.content)} bytes to ${filePath}`
  },
})
