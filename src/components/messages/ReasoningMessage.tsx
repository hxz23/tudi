import { TextAttributes } from '@opentui/core'
import type { UIMessage } from './types'
import { truncate } from '../../utils'

export function ReasoningMessage({ content }: UIMessage) {
  return (
    <box
      paddingX={2}
      paddingY={1}
      marginTop={1}
      border={['left'] as any}
      borderStyle="single"
      borderColor="#565f89"
    >
      <text attributes={TextAttributes.BOLD} content="thinking" />
      <text
        attributes={TextAttributes.DIM | TextAttributes.ITALIC}
        content={truncate(content, 1000)}
      />
    </box>
  )
}
