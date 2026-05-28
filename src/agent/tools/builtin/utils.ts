import { join } from 'node:path'

export function resolvePath(path: string, cwd: string): string {
  if (path.startsWith('/')) return path
  return join(cwd, path)
}
