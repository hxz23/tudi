export interface SkillToolParamDef {
  type: string
  description: string
  required?: boolean
}

export interface SkillToolDef {
  name: string
  description: string
  parameters: Record<string, SkillToolParamDef>
}

export interface Skill {
  name: string
  description: string
  type: 'simple' | 'complex'
  body: string
  source: string
  tools?: SkillToolDef[]
}

interface ParsedFrontmatter {
  name?: string
  description?: string
  type?: string
  tools?: SkillToolDef[]
}

export function parseFrontmatter(content: string, source: string): Skill {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) {
    throw new Error(`No frontmatter found in ${source}`)
  }

  const fmStr = match[1]!
  const body = match[2]!
  const fm = parseYamlSubset(fmStr)

  return {
    name: fm.name || source.replace(/^.*[/\\]/, '').replace(/\.md$/, ''),
    description: fm.description || '',
    type: (fm.type === 'complex' ? 'complex' : 'simple'),
    body: body.trim(),
    source,
    tools: fm.tools,
  }
}

function parseYamlSubset(yaml: string): ParsedFrontmatter {
  const result: ParsedFrontmatter = {}
  const lines = yaml.split('\n')
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    if (!line || line.trim() === '') {
      i++
      continue
    }

    const keyVal = line.match(/^(\w[\w_-]*):\s*(.*)/)
    if (!keyVal) {
      i++
      continue
    }

    const key = keyVal[1]!
    const value = keyVal[2]!
    const trimmed = value.trim()

    if (key === 'tools' && trimmed === '') {
      result.tools = parseToolsArray(lines, i + 1)
      // Skip past the tools array
      while (i < lines.length && (lines[i]?.startsWith('  - ') || lines[i]?.match(/^\s{4,}\w/) || lines[i]?.trim() === '')) {
        i++
      }
      continue
    }

    if (key === 'name' || key === 'description' || key === 'type') {
      ;(result as any)[key] = trimmed
    }

    i++
  }

  return result
}

function parseToolsArray(lines: string[], start: number): SkillToolDef[] {
  const tools: SkillToolDef[] = []
  let i = start
  let currentTool: SkillToolDef | null = null

  while (i < lines.length) {
    const line = lines[i]
    if (!line || line.trim() === '') {
      if (currentTool && !lines[i + 1]?.startsWith('    - ') && !lines[i + 1]?.startsWith('      ')) {
        tools.push(currentTool)
        currentTool = null
      }
      i++
      continue
    }

    // New tool entry: "  - name: value"
    const toolName = line.match(/^  - name:\s*(.*)/)
    if (toolName) {
      if (currentTool) tools.push(currentTool)
      currentTool = { name: toolName[1]!.trim(), description: '', parameters: {} }
      i++
      continue
    }

    // Tool description: "    description: value"
    const toolDesc = line.match(/^    description:\s*(.*)/)
    if (toolDesc && currentTool) {
      currentTool.description = toolDesc[1]!.trim()
      i++
      continue
    }

    // Parameters start: "    parameters:"
    if (line.match(/^    parameters:\s*$/) && currentTool) {
      currentTool.parameters = parseParameters(lines, i + 1)
      // Skip past parameters
      while (i < lines.length && lines[i]?.match(/^\s{6,}\w/)) {
        i++
      }
      continue
    }

    // End of tools section (back to top-level or new top-level key)
    if (!line.startsWith('  ') && !line.startsWith('    ') && line.trim() !== '') {
      if (currentTool) tools.push(currentTool)
      break
    }

    i++
  }

  if (currentTool) tools.push(currentTool)
  return tools
}

function parseParameters(lines: string[], start: number): Record<string, SkillToolParamDef> {
  const params: Record<string, SkillToolParamDef> = {}
  let i = start
  let currentParam: string | null = null
  let currentDef: SkillToolParamDef = { type: 'string', description: '' }

  while (i < lines.length) {
    const line = lines[i]
    if (!line || line.trim() === '') {
      if (currentParam) {
        params[currentParam] = { ...currentDef }
        currentParam = null
        currentDef = { type: 'string', description: '' }
      }
      i++
      continue
    }

    // Param name: "      param_name:"
    const paramName = line.match(/^      (\w[\w_-]*):\s*$/)
    if (paramName) {
      if (currentParam) {
        params[currentParam] = { ...currentDef }
      }
      currentParam = paramName[1]!
      currentDef = { type: 'string', description: '' }
      i++
      continue
    }

    // Param property: "        type: value" or "        description: value"
    const paramProp = line.match(/^        (\w+):\s*(.*)/)
    if (paramProp && currentParam) {
      const prop = paramProp[1]!
      const val = paramProp[2]!
      if (prop === 'type') currentDef.type = val.trim()
      else if (prop === 'description') currentDef.description = val.trim()
      else if (prop === 'required') currentDef.required = val.trim() === 'true'
      i++
      continue
    }

    // End of parameters (less indentation)
    if (!line.startsWith('      ') && !line.startsWith('        ') && line.trim() !== '') {
      break
    }

    i++
  }

  if (currentParam) {
    params[currentParam] = { ...currentDef }
  }

  return params
}
