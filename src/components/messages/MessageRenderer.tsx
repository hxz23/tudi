import type { UIMessage } from './types'
import { SystemMessage } from './SystemMessage'
import { UserMessage } from './UserMessage'
import { AssistantMessage } from './AssistantMessage'
import { ReasoningMessage } from './ReasoningMessage'
import { ToolMessage } from './ToolMessage'
import { ErrorMessage } from './ErrorMessage'
import { InfoMessage } from './InfoMessage'

const renderers = {
  system: SystemMessage,
  user: UserMessage,
  assistant: AssistantMessage,
  reasoning: ReasoningMessage,
  tool: ToolMessage,
  error: ErrorMessage,
  info: InfoMessage,
} satisfies Record<UIMessage['role'], (msg: UIMessage) => unknown>

export function MessageRenderer({ msg }: { msg: UIMessage }) {
  const Render = renderers[msg.role]
  return <Render {...msg} />
}
