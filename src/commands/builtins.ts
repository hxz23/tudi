import type { Command } from './types'

export function createBuiltinCommands(): Command[] {
  return [
    {
      name: 'exit',
      description: 'Exit the TuDi coding assistant',
      usage: '/exit',
      handler: () => {},
    },
    {
      name: 'help',
      description: 'Show available slash commands',
      usage: '/help',
      handler: () => {},
    },
    {
      name: 'clear',
      description: 'Clear all chat messages from the screen',
      usage: '/clear',
      handler: () => {},
    },
  ]
}
