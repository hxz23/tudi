import { useState, useRef, useMemo, useCallback } from 'react'
import { useKeyboard } from '@opentui/react'
import { TextAttributes } from '@opentui/core'
import type { KeyEvent } from '@opentui/core'
import type { Agent } from '../agent/agent'
import type { CommandRegistry, CommandContext } from '../commands'
import { SuggestionPanel } from './SuggestionPanel'
import { MODES, type AgentMode } from '../agent/mode'

interface InputAreaProps {
  agentRef: React.RefObject<Agent | null>
  registry: CommandRegistry
  commandContext: CommandContext
  mode: AgentMode
  onModeChange: (mode: AgentMode) => void
  pendingApproval?: { name: string } | null
  onApprove?: (approved: boolean) => void
  messagesLength: number
}

export function InputArea({ agentRef, registry, commandContext, mode, onModeChange, pendingApproval, onApprove, messagesLength }: InputAreaProps) {
  const [input, setInput] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(0)

  const partial = input.startsWith('/') ? input.slice(1) : ''
  const filteredCommands = useMemo(
    () => registry.filter(partial),
    [registry, partial]
  )

  // Ref so keyboard handler always reads latest values without re-subscribing
  const stateRef = useRef({ showSuggestions, selectedIndex, filteredCommands })
  stateRef.current = { showSuggestions, selectedIndex, filteredCommands }

  const modeRef = useRef(mode)
  modeRef.current = mode

  useKeyboard((e: KeyEvent) => {
    // Tool approval: y/n/escape keys take priority, any other key = deny
    if (pendingApproval && onApprove) {
      if (e.name === 'y') {
        e.preventDefault()
        onApprove(true)
        return
      }
      if (e.name === 'n' || e.name === 'escape') {
        e.preventDefault()
        onApprove(false)
        return
      }
      // Any other key: treat as deny
      onApprove(false)
      return
    }

    const s = stateRef.current
    if (s.showSuggestions && s.filteredCommands.length > 0) {
      if (e.name === 'tab') {
        e.preventDefault()
        const cmd = s.filteredCommands[s.selectedIndex]
        if (cmd) {
          setInput(`/${cmd.name} `)
          setShowSuggestions(false)
        }
      } else if (e.name === 'down') {
        e.preventDefault()
        setSelectedIndex((prev) => Math.min(prev + 1, s.filteredCommands.length - 1))
      } else if (e.name === 'up') {
        e.preventDefault()
        setSelectedIndex((prev) => Math.max(prev - 1, 0))
      } else if (e.name === 'escape') {
        e.preventDefault()
        setShowSuggestions(false)
      }
      return
    }

    // Tab cycles agent mode when no suggestions are open
    if (e.name === 'tab') {
      e.preventDefault()
      const idx = MODES.indexOf(modeRef.current)
      onModeChange(MODES[(idx + 1) % MODES.length]!)
    }
  })

  const handleInput = useCallback((value: string) => {
    setInput(value)
    if (value.startsWith('/')) {
      setShowSuggestions(true)
      setSelectedIndex(0)
    } else {
      setShowSuggestions(false)
    }
  }, [])

  const handleSubmit = useCallback((value: unknown) => {
    if (typeof value !== 'string' || !value.trim() || !agentRef.current) return
    const text = value.trim()

    // If suggestions are open with matches, execute the selected command
    if (showSuggestions && filteredCommands.length > 0) {
      const cmd = filteredCommands[selectedIndex]
      if (cmd) {
        cmd.handler(commandContext, text)
        setInput('')
        setShowSuggestions(false)
        return
      }
    }

    const match = registry.match(text)
    if (match) {
      match.command.handler(commandContext, match.rawInput)
      setInput('')
      setShowSuggestions(false)
      return
    }

    if (text.startsWith('/')) {
      setInput('')
      setShowSuggestions(false)
      return
    }

    setInput('')
    setShowSuggestions(false)
    agentRef.current.send(text)
  }, [agentRef, registry, commandContext, showSuggestions, filteredCommands, selectedIndex])

  return (
    <box key={`input-${messagesLength}`} style={{ width: '100%', marginTop: 1, backgroundColor: '#1a1b26' }}>
      <SuggestionPanel
        commands={filteredCommands}
        selectedIndex={selectedIndex}
        visible={showSuggestions}
      />
      <input
        placeholder="> "
        focused
        value={input}
        onInput={handleInput}
        onSubmit={handleSubmit}
      />
      <box paddingX={1}>
        {MODES.map((m) => (
          <text
            attributes={m === mode ? TextAttributes.BOLD : TextAttributes.DIM}
            content={m === mode ? `[${m}] ` : ` ${m}  `}
          />
        ))}
      </box>
    </box>
  )
}
