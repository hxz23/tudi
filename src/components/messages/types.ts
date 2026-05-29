export interface UIMessage {
  role: 'user' | 'assistant' | 'system' | 'tool' | 'error' | 'reasoning' | 'info'
  content: string
  isStreaming?: boolean
  toolName?: string
}
