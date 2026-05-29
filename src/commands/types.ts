export interface Command {
  name: string
  description: string
  usage?: string
  handler: (ctx: CommandContext, rawInput: string) => void
}

export interface CommandContext {
  exit: () => void
  clearMessages: () => void
  showHelp: () => void
  allCommands: () => Array<{ name: string; description: string }>
  setMode: (mode: 'agent' | 'plan' | 'yolo') => void
  getMode: () => string
}

export interface CommandMatch {
  command: Command
  rawInput: string
}
