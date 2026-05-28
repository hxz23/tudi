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
import { CommandRegistry, createBuiltinCommands } from './commands'
import type { CommandContext } from './commands'
import { InputArea } from './components/InputArea'
import { WelcomeCard } from './components/WelcomeCard'
import { MessageRenderer } from './components/messages/MessageRenderer'
import type { UIMessage } from './components/messages/types'
import { buildHelpText } from './utils'
import { useBusBridge } from './hooks/useBusBridge'

// ============================================================
// App 组件
// ============================================================

const cwd = process.cwd()

function App() {
    const agentRef = useRef<Agent | null>(null)
    const [messages, setMessages] = useState<UIMessage[]>([])
    const [status, setStatus] = useState('ready')  // ready | thinking | tool | error

    // ── 启动 Agent ──
    useEffect(() => {
        const start = async () => {
            const agent = new Agent(cwd)
            agentRef.current = agent
            await agent.start()
        }
        start()

        return () => {
            agentRef.current?.end()
        }
    }, [])

    // ── Bus → UI Bridge ──
    useBusBridge(setMessages, setStatus)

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

    // ── 渲染 ──
    return (
        <scrollbox stickyScroll={true} stickyStart="bottom" scrollY>
            {/* Welcome / Header */}

            <WelcomeCard cwd={cwd} />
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
