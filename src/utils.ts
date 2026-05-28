export function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text
  return text.slice(0, maxLen) + '...'
}

export function buildHelpText(commands: Array<{ name: string; description: string }>): string {
  const lines = ['Available commands:', '']
  for (const cmd of commands) {
    lines.push(`  /${cmd.name.padEnd(10)} - ${cmd.description}`)
  }
  return lines.join('\n')
}
