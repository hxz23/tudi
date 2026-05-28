import { useEffect } from 'react'
import { bus } from '../bus/bus'
import type { UIMessage } from '../components/messages/types'

export function useBusBridge(
  setMessages: React.Dispatch<React.SetStateAction<UIMessage[]>>,
  setStatus: React.Dispatch<React.SetStateAction<string>>
) {
  useEffect(() => {
    const onMessageAdd = (msg: { role: string; content: unknown }) => {
      setMessages((prev) => [
        ...prev,
        {
          role: msg.role as UIMessage['role'],
          content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
        },
      ])
    }

    const onMessageDelta = (text: string) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        if (last?.role === 'assistant' && last.isStreaming) {
          return [...prev.slice(0, -1), { ...last, content: last.content + text }]
        }
        return [...prev, { role: 'assistant' as const, content: text, isStreaming: true }]
      })
    }

    const onMessageDone = () => {
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        if (last?.isStreaming) {
          return [...prev.slice(0, -1), { ...last, isStreaming: false }]
        }
        return prev
      })
      setStatus('ready')
    }

    const onToolStart = (data: { name: string }) => {
      setStatus('tool')
      setMessages((prev) => [
        ...prev,
        { role: 'tool' as const, content: `Running: ${data.name}...`, toolName: data.name },
      ])
    }

    const onToolEnd = (data: { name: string; output?: string }) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        const outputSnippet = data.output ? data.output.slice(0, 500) : '(no output)'
        if (last?.role === 'tool') {
          return [...prev.slice(0, -1), { role: 'tool' as const, content: outputSnippet, toolName: data.name }]
        }
        return [...prev, { role: 'tool' as const, content: outputSnippet, toolName: data.name }]
      })
    }

    const onTurnStart = () => {
      setStatus('thinking')
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        if (last?.role === 'reasoning' && last.isStreaming) {
          return [...prev.slice(0, -1), { ...last, isStreaming: false }]
        }
        return prev
      })
    }

    const onTurnDone = () => {
      setStatus('ready')
    }

    const onThinking = (text: string) => {
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        if (last?.role === 'reasoning' && last.isStreaming) {
          return [...prev.slice(0, -1), { ...last, content: last.content + text }]
        }
        return [...prev, { role: 'reasoning' as const, content: text, isStreaming: true }]
      })
    }

    const onError = (err: Error) => {
      setStatus('error')
      setMessages((prev) => [...prev, { role: 'error' as const, content: `Error: ${err.message}` }])
    }

    const onContextCompact = (tokens: number) => {
      setMessages((prev) => [
        ...prev,
        { role: 'system' as const, content: `[Context compacted to ~${tokens} tokens]` },
      ])
    }

    bus.on('message:add', onMessageAdd)
    bus.on('message:delta', onMessageDelta)
    bus.on('message:done', onMessageDone)
    bus.on('tool:start', onToolStart)
    bus.on('tool:end', onToolEnd)
    bus.on('turn:start', onTurnStart)
    bus.on('turn:done', onTurnDone)
    bus.on('thinking', onThinking)
    bus.on('error', onError)
    bus.on('context:compact', onContextCompact)

    return () => {
      bus.off('message:add', onMessageAdd)
      bus.off('message:delta', onMessageDelta)
      bus.off('message:done', onMessageDone)
      bus.off('tool:start', onToolStart)
      bus.off('tool:end', onToolEnd)
      bus.off('turn:start', onTurnStart)
      bus.off('turn:done', onTurnDone)
      bus.off('thinking', onThinking)
      bus.off('error', onError)
      bus.off('context:compact', onContextCompact)
    }
  }, [])
}
