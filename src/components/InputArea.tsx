import { useState, useRef, useMemo, useCallback } from 'react'
import { useKeyboard } from '@opentui/react'
import type { KeyEvent } from '@opentui/core'
import type { Agent } from '../agent/agent'
import type { CommandRegistry, CommandContext } from '../commands'
import { SuggestionPanel } from './SuggestionPanel'

interface InputAreaProps {
  agentRef: React.RefObject<Agent | null>
  registry: CommandRegistry
  commandContext: CommandContext
}

export function InputArea({ agentRef, registry, commandContext }: InputAreaProps) {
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

  useKeyboard((e: KeyEvent) => {
    const s = stateRef.current
    if (!s.showSuggestions || s.filteredCommands.length === 0) return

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
        cmd.handler(commandContext)
        setInput('')
        setShowSuggestions(false)
        return
      }
    }

    const match = registry.match(text)
    if (match) {
      match.command.handler(commandContext)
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
    <box style={{ width: '100%', marginTop: 1, backgroundColor: '#1a1b26' }}>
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
    </box>
  )
}
