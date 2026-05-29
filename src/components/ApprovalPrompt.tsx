import { TextAttributes } from '@opentui/core'
import type { ToolApproveData } from '../bus/bus'

interface ApprovalPromptProps {
  data: ToolApproveData
  onApprove: (approved: boolean) => void
}

export function ApprovalPrompt({ data, onApprove: _onApprove }: ApprovalPromptProps) {
  return (
    <box
      paddingX={2}
      paddingY={1}
      marginTop={1}
      border={true}
      borderStyle="single"
      borderColor="#e0af68"
      backgroundColor="#2a1f1a"
    >
      <text attributes={TextAttributes.BOLD} content={`Approve tool: ${data.name}`} />
      <text attributes={TextAttributes.DIM} content={`  Input: ${data.input.slice(0, 200)}`} />
      <text
        attributes={TextAttributes.BOLD}
        content="  [y]es  /  [n]o"
      />
    </box>
  )
}
