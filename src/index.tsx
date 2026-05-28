// src/index.tsx
//
// TuDi TUI 入口
// - 使用 OpenTUI + React 渲染
// - 通过 bus.ts 监听 Agent 事件，更新 UI 状态
// - Agent 层与 UI 层完全解耦

import { ConsolePosition, createCliRenderer, TextAttributes } from '@opentui/core'
import { createRoot } from '@opentui/react'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Agent } from './agent/agent'
import { bus } from './bus/bus'
import type { ChatMessage } from './deepseek/client'
import { CommandRegistry, createBuiltinCommands } from './commands'
import type { CommandContext } from './commands'
import { InputArea } from './components/InputArea'

// ============================================================
// UI State（纯展示，不持久化）
// ============================================================

interface UIMessage {
    role: 'user' | 'assistant' | 'system' | 'tool' | 'error' | 'reasoning'
    content: string
    isStreaming?: boolean
    toolName?: string
}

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
                <box key={i}>{renderMessage(msg)}</box>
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
// 消息卡片渲染
// ============================================================

function WelcomeCard() {
    return (
        <box
            alignItems="center"
            justifyContent="center"
            padding={2}
            border={true}
            borderStyle="rounded"
            borderColor="#565f89"
            backgroundColor="#1a1b26"
        >
            <ascii-font font="tiny" text="TuDi" />
            <text attributes={TextAttributes.DIM} content={`  ${process.cwd()}  `} />
            <text>大圣安好，小神乃是卦山土地，不知有何差遣？</text>
        </box>
    )

}

function renderMessage(msg: UIMessage) {
    switch (msg.role) {
        case 'system':
            return renderSystem(msg)
        case 'user':
            return renderUser(msg)
        case 'assistant':
            return renderAssistant(msg)
        case 'reasoning':
            return renderReasoning(msg)
        case 'tool':
            return renderTool(msg)
        case 'error':
            return renderError(msg)
    }
}

function renderSystem(msg: UIMessage) {
    return (
        <box paddingX={2} paddingY={1} marginTop={1}>
            <text attributes={TextAttributes.DIM} content={`- ${msg.content}`} />
        </box>
    )
}

function renderUser(msg: UIMessage) {
    return (
        <box
            paddingX={2}
            paddingY={1}
            marginTop={1}
            border={['left'] as any}
            borderStyle="heavy"
            borderColor="#7aa2f7"
            backgroundColor="#1a1b26"
        >
            <text attributes={TextAttributes.BOLD} content="> " />
            <text content={truncate(msg.content, 2000)} />
        </box>
    )
}

function renderAssistant(msg: UIMessage) {
    return (
        <box paddingX={2} paddingY={1} marginTop={1}>
            <text attributes={TextAttributes.BOLD} content={`assistant`} />
            <text
                attributes={msg.isStreaming ? TextAttributes.BOLD : undefined}
                content={truncate(msg.content, 2000)}
            />
        </box>
    )
}

function renderReasoning(msg: UIMessage) {
    return (
        <box
            paddingX={2}
            paddingY={1}
            marginTop={1}
            border={['left'] as any}
            borderStyle="single"
            borderColor="#565f89"
        >
            <text attributes={TextAttributes.BOLD} content={`thinking`} />
            <text
                attributes={TextAttributes.DIM | TextAttributes.ITALIC}
                content={truncate(msg.content, 1000)}
            />
        </box>
    )
}

function renderTool(msg: UIMessage) {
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
            <text attributes={TextAttributes.BOLD} content={`${msg.toolName ?? 'Tool'}: `} />
            <text attributes={TextAttributes.DIM} content={truncate(msg.content, 500)} />
        </box>
    )
}

function renderError(msg: UIMessage) {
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
            <text attributes={TextAttributes.BOLD} content={truncate(msg.content, 2000)} />
        </box>
    )
}

// ============================================================
// 工具函数
// ============================================================

function truncate(text: string, maxLen: number): string {
    if (text.length <= maxLen) return text
    return text.slice(0, maxLen) + '...'
}

function buildHelpText(commands: Array<{ name: string; description: string }>): string {
    const lines = ['Available commands:', '']
    for (const cmd of commands) {
        lines.push(`  /${cmd.name.padEnd(10)} - ${cmd.description}`)
    }
    return lines.join('\n')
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
