import type { Command } from './types'

export function createBuiltinCommands(): Command[] {
  return [
    {
      name: 'exit',
      description: 'Exit the TuDi coding assistant',
      usage: '/exit',
      handler: (_ctx, _raw) => {},
    },
    {
      name: 'help',
      description: 'Show available slash commands',
      usage: '/help',
      handler: (_ctx, _raw) => {},
    },
    {
      name: 'clear',
      description: 'Clear all chat messages from the screen',
      usage: '/clear',
      handler: (_ctx, _raw) => {},
    },
    {
      name: 'mod',
      description: 'Switch agent mode (agent / plan / yolo)',
      usage: '/mod [agent|plan|yolo]',
      handler: (_ctx, _raw) => {},
    },
    {
      name: 'think',
      description: 'Toggle thinking mode (on / off)',
      usage: '/think [on|off]',
      handler: (_ctx, _raw) => {},
    },
    {
      name: 'effort',
      description: 'Set reasoning effort (max / high)',
      usage: '/effort [max|high]',
      handler: (_ctx, _raw) => {},
    },
  ]
}
