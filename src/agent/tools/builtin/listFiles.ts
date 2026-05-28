import { readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolvePath } from './utils'
import { buildTool } from '../builder'

export const ListFilesTool = buildTool<{ path?: string }>({
  name: 'ListFiles',
  description: '列出目录下的文件和子目录。',
  parameters: {
    path: { type: 'string', description: '目录路径，默认为 cwd' },
  },
  readonly: true,
  allowedInPlanMode: true,

  async handler(input, ctx) {
    const dir = input.path ? resolvePath(input.path, ctx.cwd) : ctx.cwd
    if (!existsSync(dir)) return `Error: Directory not found: ${dir}`

    const entries = await readdir(dir, { withFileTypes: true })
    const names = entries
      .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
      .sort()
    return names.join('\n')
  },
})
