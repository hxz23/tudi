export interface Command {
  name: string
  description: string
  usage?: string
  handler: (ctx: CommandContext) => void
}

export interface CommandContext {
  exit: () => void
  clearMessages: () => void
  showHelp: () => void
  allCommands: () => Array<{ name: string; description: string }>
}

export interface CommandMatch {
  command: Command
  rawInput: string
}
