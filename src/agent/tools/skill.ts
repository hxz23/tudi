import { readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Skill } from './skill-types'
import { parseFrontmatter } from './skill-types'

export class SkillRegistry {
  private skills = new Map<string, Skill>()
  readonly dirs: string[]

  constructor(cwd: string) {
    this.dirs = [
      join(cwd, '.tu', 'skills'),
      join(cwd, '.claude', 'skills'),
    ]
  }

  async load(): Promise<void> {
    for (const dir of this.dirs) {
      if (!existsSync(dir)) continue
      const files = await readdir(dir)
      for (const file of files) {
        if (!file.endsWith('.md')) continue
        try {
          const content = await readFile(join(dir, file), 'utf-8')
          const skill = parseFrontmatter(content, join(dir, file))
          this.skills.set(skill.name, skill)
        } catch {
          // Skip files with invalid frontmatter
        }
      }
    }
  }

  get(name: string): Skill | undefined {
    return this.skills.get(name)
  }

  getAll(): Skill[] {
    return [...this.skills.values()]
  }

  getNames(): string[] {
    return [...this.skills.keys()]
  }

  getComplexSkills(): Skill[] {
    return this.getAll().filter((s) => s.type === 'complex')
  }

  get size(): number {
    return this.skills.size
  }
}
