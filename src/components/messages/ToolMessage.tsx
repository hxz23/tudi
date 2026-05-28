import { TextAttributes } from '@opentui/core'
import type { UIMessage } from './types'
import { truncate } from '../../utils'

export function ToolMessage({ content, toolName }: UIMessage) {
  return (
    <box
      paddingX={2}
      paddingY={1}
      marginTop={1}
      border={true}
      borderStyle="single"
      borderColor="#e0af68"
      backgroundColor="#1e2030"
    >
      <text attributes={TextAttributes.BOLD} content={`${toolName ?? 'Tool'}: `} />
      <text attributes={TextAttributes.DIM} content={truncate(content, 500)} />
    </box>
  )
}
