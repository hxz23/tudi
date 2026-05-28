export interface UIMessage {
  role: 'user' | 'assistant' | 'system' | 'tool' | 'error' | 'reasoning'
  content: string
  isStreaming?: boolean
  toolName?: string
}
