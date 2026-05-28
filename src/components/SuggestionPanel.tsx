import { TextAttributes } from '@opentui/core'
import type { Command } from '../commands/types'

interface SuggestionPanelProps {
  commands: Command[]
  selectedIndex: number
  visible: boolean
}

export function SuggestionPanel({ commands, selectedIndex, visible }: SuggestionPanelProps) {
  if (!visible) return null

  return (
    <box
      border={true}
      borderStyle="single"
      borderColor="#565f89"
      backgroundColor="#1a1b26"
      paddingX={1}
      paddingY={0}
    >
      {commands.length === 0 ? (
        <text attributes={TextAttributes.DIM} content="  No matching commands" />
      ) : (
        commands.map((cmd, i) => (
          <box
            key={cmd.name}
            backgroundColor={i === selectedIndex ? '#3b4261' : undefined}
          >
            <text
              attributes={i === selectedIndex ? TextAttributes.BOLD : undefined}
              content={`  ${i === selectedIndex ? '> ' : '  '}/${cmd.name}  `}
            />
            <text
              attributes={TextAttributes.DIM}
              content={`- ${cmd.description}`}
            />
          </box>
        ))
      )}
    </box>
  )
}
