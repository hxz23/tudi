import { buildTool } from './builder'
import type { SkillRegistry } from './skill'

export function buildSkillTool(registry: SkillRegistry) {
  const names = registry.getNames()
  const desc = names.length > 0
    ? `Available: ${names.join(', ')}`
    : 'No skills loaded. Place .md files in .tu/skills/ or .claude/skills/'

  return buildTool<{ skill: string }>({
    name: 'Skill',
    description: `Invoke a user-defined skill by name to get specialized instructions. ${desc}`,
    parameters: {
      skill: {
        type: 'string',
        description: `Name of the skill to invoke. ${desc}`,
      },
    },
    required: ['skill'],
    readonly: true,

    async handler(input) {
      const skill = registry.get(input.skill)
      if (!skill) {
        return `Error: Unknown skill "${input.skill}". Available: ${registry.getNames().join(', ')}`
      }
      return `Skill "${skill.name}" loaded:\n\n${skill.body}`
    },
  })
}
