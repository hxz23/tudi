import { TextAttributes } from '@opentui/core'
import type { UIMessage } from './types'

export function InfoMessage({ content }: UIMessage) {
  return (
    <box paddingX={2} paddingY={1} marginTop={1}>
      <text attributes={TextAttributes.DIM} content={`ℹ ${content}`} />
    </box>
  )
}
