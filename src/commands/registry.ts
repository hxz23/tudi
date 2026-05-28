import type { Command, CommandMatch } from './types'

export class CommandRegistry {
  private commands = new Map<string, Command>()

  register(cmd: Command): this {
    this.commands.set(cmd.name.toLowerCase(), cmd)
    return this
  }

  registerAll(cmds: Command[]): this {
    for (const cmd of cmds) this.register(cmd)
    return this
  }

  get(name: string): Command | undefined {
    return this.commands.get(name.toLowerCase())
  }

  getAll(): Command[] {
    return [...this.commands.values()]
  }

  filter(partial: string): Command[] {
    const lower = partial.toLowerCase()
    return this.getAll().filter((cmd) => cmd.name.startsWith(lower))
  }

  match(rawInput: string): CommandMatch | null {
    const trimmed = rawInput.trim()
    if (!trimmed.startsWith('/')) return null
    const name = trimmed.slice(1).split(/\s+/)[0]
    if (!name) return null
    const command = this.get(name)
    if (!command) return null
    return { command, rawInput: trimmed }
  }
}
