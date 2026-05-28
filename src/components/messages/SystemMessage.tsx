import { TextAttributes } from '@opentui/core'
import type { UIMessage } from './types'

export function SystemMessage({ content }: UIMessage) {
  return (
    <box paddingX={2} paddingY={1} marginTop={1}>
      <text attributes={TextAttributes.DIM} content={`- ${content}`} />
    </box>
  )
}
