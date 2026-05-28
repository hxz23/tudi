import { TextAttributes } from '@opentui/core'
import type { UIMessage } from './types'
import { truncate } from '../../utils'

export function ErrorMessage({ content }: UIMessage) {
  return (
    <box
      paddingX={2}
      paddingY={1}
      marginTop={1}
      border={['left'] as any}
      borderStyle="heavy"
      borderColor="#f7768e"
      backgroundColor="#1a1b26"
    >
      <text attributes={TextAttributes.BOLD} content="✗ error" />
      <text attributes={TextAttributes.BOLD} content={truncate(content, 2000)} />
    </box>
  )
}
