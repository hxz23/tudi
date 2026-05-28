import { resolve } from 'node:path'
import { resolvePath } from './utils'
import { buildTool } from '../builder'

export const GlobTool = buildTool<{ pattern: string; cwd?: string }>({
  name: 'Glob',
  description: '使用 glob 模式搜索匹配的文件路径。',
  parameters: {
    pattern: { type: 'string', description: 'glob 模式，如 **/*.ts' },
    cwd: { type: 'string', description: '搜索的根目录，默认为当前工作目录' },
  },
  required: ['pattern'],
  readonly: true,
  allowedInPlanMode: true,

  async handler(input, ctx) {
    const searchDir = input.cwd ? resolvePath(input.cwd, ctx.cwd) : ctx.cwd
    const { Glob } = await import('bun')
    const g = new Glob(input.pattern)
    const files: string[] = []
    for await (const file of g.scan({ cwd: searchDir, dot: false })) {
      if (file.includes('node_modules')) continue
      files.push(resolve(searchDir, file))
      if (files.length >= 200) break
    }
    return files.length > 0 ? files.join('\n') : 'No files found.'
  },
})
