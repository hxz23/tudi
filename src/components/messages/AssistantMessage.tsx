import { TextAttributes } from '@opentui/core'
import type { UIMessage } from './types'
import { truncate } from '../../utils'

export function AssistantMessage({ content, isStreaming }: UIMessage) {
  return (
    <box paddingX={2} paddingY={1} marginTop={1}>
      <text attributes={TextAttributes.BOLD} content="assistant" />
      <text
        attributes={isStreaming ? TextAttributes.BOLD : undefined}
        content={truncate(content, 2000)}
      />
    </box>
  )
}
