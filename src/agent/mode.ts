export type AgentMode = 'agent' | 'plan' | 'yolo'

export const MODES: AgentMode[] = ['agent', 'plan', 'yolo']

export const DEFAULT_MODE: AgentMode = 'agent'

export function isValidMode(mode: string): mode is AgentMode {
  return MODES.includes(mode as AgentMode)
}
