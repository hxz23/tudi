// src/index.tsx
//
// TuDi TUI 入口
// - 使用 OpenTUI + React 渲染
// - 通过 bus.ts 监听 Agent 事件，更新 UI 状态
// - Agent 层与 UI 层完全解耦

import { ConsolePosition, createCliRenderer } from '@opentui/core'
import { createRoot } from '@opentui/react'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Agent } from './agent/agent'
import { bus } from './bus/bus'
import type { ChatMessage } from './deepseek/client'
import { CommandRegistry, createBuiltinCommands } from './commands'
import type { CommandContext } from './commands'
import { InputArea } from './components/InputArea'
import { WelcomeCard } from './components/WelcomeCard'
import { MessageRenderer } from './components/messages/MessageRenderer'
import type { UIMessage } from './components/messages/types'
import { buildHelpText } from './utils'

// ============================================================
// App 组件
// ============================================================

function App() {
    const agentRef = useRef<Agent | null>(null)
    const [messages, setMessages] = useState<UIMessage[]>([])
    const [status, setStatus] = useState('ready')  // ready | thinking | tool | error

    // ── 启动 Agent ──
    useEffect(() => {
        const start = async () => {
            const agent = new Agent(process.cwd())
            agentRef.current = agent
            await agent.start()
        }
        start()

        return () => {
            agentRef.current?.end()
        }
    }, [])

    // ── Bus → UI Bridge ──
    useEffect(() => {
        const handlers: Array<{ event: string; fn: (...args: any[]) => void }> = [
            {
                event: 'message:add',
                fn: (msg: ChatMessage) => {
                    setMessages((prev) => [
                        ...prev,
                        {
                            role: msg.role,
                            content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content),
                        },
                    ])
                },
            },
            {
                event: 'message:delta',
                fn: (text: string) => {
                    setMessages((prev) => {
                        const last = prev[prev.length - 1]
                        if (last?.role === 'assistant' && last.isStreaming) {
                            return [
                                ...prev.slice(0, -1),
                                { ...last, content: last.content + text },
                            ]
                        }
                        return [
                            ...prev,
                            { role: 'assistant', content: text, isStreaming: true },
                        ]
                    })
                },
            },
            {
                event: 'message:done',
                fn: () => {
                    setMessages((prev) => {
                        const last = prev[prev.length - 1]
                        if (last?.isStreaming) {
                            return [
                                ...prev.slice(0, -1),
                                { ...last, isStreaming: false },
                            ]
                        }
                        return prev
                    })
                    setStatus('ready')
                },
            },
            {
                event: 'tool:start',
                fn: (data: { name: string }) => {
                    setStatus('tool')
                    setMessages((prev) => [
                        ...prev,
                        { role: 'tool', content: `Running: ${data.name}...`, toolName: data.name },
                    ])
                },
            },
            {
                event: 'tool:end',
                fn: (data: { name: string; output?: string }) => {
                    setMessages((prev) => {
                        const last = prev[prev.length - 1]
                        const outputSnippet = data.output
                            ? data.output.slice(0, 500)
                            : '(no output)'
                        if (last?.role === 'tool') {
                            return [
                                ...prev.slice(0, -1),
                                { role: 'tool', content: outputSnippet, toolName: data.name },
                            ]
                        }
                        return [
                            ...prev,
                            { role: 'tool', content: outputSnippet, toolName: data.name },
                        ]
                    })
                },
            },
            {
                event: 'turn:start',
                fn: () => {
                    setStatus('thinking')
                    setMessages((prev) => {
                        const last = prev[prev.length - 1]
                        if (last?.role === 'reasoning' && last.isStreaming) {
                            return [
                                ...prev.slice(0, -1),
                                { ...last, isStreaming: false },
                            ]
                        }
                        return prev
                    })
                },
            },
            {
                event: 'turn:done',
                fn: () => {
                    setStatus('ready')
                },
            },
            {
                event: 'thinking',
                fn: (text: string) => {
                    setMessages((prev) => {
                        const last = prev[prev.length - 1]
                        if (last?.role === 'reasoning' && last.isStreaming) {
                            return [
                                ...prev.slice(0, -1),
                                { ...last, content: last.content + text },
                            ]
                        }
                        return [
                            ...prev,
                            { role: 'reasoning', content: text, isStreaming: true },
                        ]
                    })
                },
            },
            {
                event: 'error',
                fn: (err: Error) => {
                    setStatus('error')
                    setMessages((prev) => [
                        ...prev,
                        { role: 'error', content: `Error: ${err.message}` },
                    ])
                },
            },
            {
                event: 'context:compact',
                fn: (tokens: number) => {
                    setMessages((prev) => [
                        ...prev,
                        { role: 'system', content: `[Context compacted to ~${tokens} tokens]` },
                    ])
                },
            },
        ]

        // 注册所有监听
        const unsubs = handlers.map(({ event, fn }) => {
            bus.on(event as any, fn as any)
            return () => bus.off(event as any, fn as any)
        })

        return () => unsubs.forEach((unsub) => unsub())
    }, [])

    // ── 命令回调 ──
    const handleExit = useCallback(() => {
        agentRef.current?.end()
        process.exit(0)
    }, [])

    const handleClearMessages = useCallback(() => {
        setMessages([])
    }, [])

    // ── 命令注册 ──
    const [registry] = useState(() => {
        const reg = new CommandRegistry()
        reg.registerAll(createBuiltinCommands())
        return reg
    })

    const handleShowHelp = useCallback(() => {
        setMessages((prev) => [
            ...prev,
            { role: 'system' as const, content: buildHelpText(registry.getAll()) },
        ])
    }, [registry])

    // Wire handlers into commands (idempotent, runs each render)
    registry.get('exit')!.handler = () => handleExit()
    registry.get('help')!.handler = () => handleShowHelp()
    registry.get('clear')!.handler = () => handleClearMessages()

    const commandContext: CommandContext = useMemo(() => ({
        exit: handleExit,
        clearMessages: handleClearMessages,
        showHelp: handleShowHelp,
        allCommands: () => registry.getAll().map((c) => ({ name: c.name, description: c.description })),
    }), [handleExit, handleClearMessages, handleShowHelp, registry])

    // ── 状态栏文字 ──
    const statusText = status === 'thinking'
        ? 'Thinking...'
        : status === 'tool'
            ? 'Running tool...'
            : status === 'error'
                ? 'Error'
                : 'Ready'

    // ── 渲染 ──
    return (
        <scrollbox stickyScroll={true} stickyStart="bottom" scrollY>
            {/* Welcome / Header */}

            <WelcomeCard />
            {/* Messages */}
            {messages.map((msg, i) => (
                <box key={i}><MessageRenderer msg={msg} /></box>
            ))}

            {/* Input */}
            <InputArea
                agentRef={agentRef}
                registry={registry}
                commandContext={commandContext}
            />
        </scrollbox>
    )
}

// ============================================================
// 启动
// ============================================================

const renderer = await createCliRenderer({
    targetFps: 60, consoleOptions: {
        position: ConsolePosition.BOTTOM,
        sizePercent: 30,
        colorInfo: "#00FFFF",
    }
});
createRoot(renderer).render(<App />)
