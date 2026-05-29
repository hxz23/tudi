import { z } from 'zod'
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolvePath } from './utils'
import { buildTool } from '../builder'

const editSchema = z.object({
  path: z.string().min(1).describe('文件路径'),
  old_string: z.string().min(1).describe('要被替换的原始文本（必须精确匹配）'),
  new_string: z.string().describe('替换后的新文本'),
})

export const EditTool = buildTool({
  name: 'Edit',
  description: '对文件进行精确的字符串替换。需要提供 old_string（要被替换的原文）和 new_string（替换后的文本）。',
  parameters: {
    path: { type: 'string', description: '文件路径' },
    old_string: { type: 'string', description: '要被替换的原始文本（必须精确匹配）' },
    new_string: { type: 'string', description: '替换后的新文本' },
  },
  required: ['path', 'old_string', 'new_string'],
  inputSchema: editSchema,

  async handler(input, ctx) {
    const filePath = resolvePath(input.path, ctx.cwd)
    if (!existsSync(filePath)) return `Error: File not found: ${filePath}`

    const content = await readFile(filePath, 'utf-8')
    const index = content.indexOf(input.old_string)
    if (index === -1) {
      return `Error: old_string not found in ${filePath}. Make sure it matches exactly (including whitespace).`
    }

    const secondIndex = content.indexOf(input.old_string, index + 1)
    if (secondIndex !== -1) {
      return `Error: old_string found ${content.split(input.old_string).length - 1} times in ${filePath}. Provide more context to make it unique, or use replace_all.`
    }

    const newContent = content.replace(input.old_string, input.new_string)
    await writeFile(filePath, newContent, 'utf-8')
    return `Successfully edited ${filePath}`
  },
})
