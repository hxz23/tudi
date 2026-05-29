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
import { ApprovalPrompt } from './components/ApprovalPrompt'
import { MessageRenderer } from './components/messages/MessageRenderer'
import type { UIMessage } from './components/messages/types'
import { buildHelpText } from './utils'
import { useBusBridge } from './hooks/useBusBridge'
import { DEFAULT_MODE, type AgentMode } from './agent/mode'
import { getDefaultMode } from './config'
import { bus } from './bus/bus'
import type { ToolApproveData } from './bus/bus'

// ============================================================
// App 组件
// ============================================================

const cwd = process.cwd()
// const cwd = "/Users/haoxuezhi/Documents/self_code/tudi-test";

function App() {
    const agentRef = useRef<Agent | null>(null)
    const [messages, setMessages] = useState<UIMessage[]>([])
    const [status, setStatus] = useState('ready')  // ready | thinking | tool | error
    const [mode, setMode] = useState<AgentMode>(() => (getDefaultMode() as AgentMode) || DEFAULT_MODE)
    const [pendingApproval, setPendingApproval] = useState<ToolApproveData | null>(null)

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

    // ── Tool 审批监听 ──
    useEffect(() => {
        const handler = (data: ToolApproveData) => setPendingApproval(data)
        bus.on('tool:approve', handler)
        return () => { bus.off('tool:approve', handler) }
    }, [])

    const handleApprove = useCallback((approved: boolean) => {
        agentRef.current?.approveCurrent(approved)
        setPendingApproval(null)
    }, [])

    // ── 命令回调 ──
    const handleExit = useCallback(() => {
        agentRef.current?.end()
        process.exit(0)
    }, [])

    const handleClearMessages = useCallback(() => {
        setMessages([])
    }, [])

    const handleSetMode = useCallback((newMode: AgentMode) => {
        setMode(newMode)
        agentRef.current?.setMode(newMode)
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
    // /mod agent|plan|yolo — switches mode
    registry.get('mod')!.handler = (ctx, rawInput) => {
        const parts = rawInput.trim().split(/\s+/)
        const arg = parts[1]
        if (arg === 'agent' || arg === 'plan' || arg === 'yolo') {
            ctx.setMode(arg)
        } else {
            setMessages((prev) => [...prev, { role: 'system' as const, content: 'Usage: /mod [agent|plan|yolo]' }])
        }
    }

    registry.get('think')!.handler = (_ctx, rawInput) => {
        const parts = rawInput.trim().split(/\s+/)
        const arg = parts[1]
        if (arg === 'on') agentRef.current?.setThinking(true)
        else if (arg === 'off') agentRef.current?.setThinking(false)
        else setMessages((prev) => [...prev, { role: 'system' as const, content: 'Usage: /think [on|off]' }])
    }

    registry.get('effort')!.handler = (_ctx, rawInput) => {
        const parts = rawInput.trim().split(/\s+/)
        const arg = parts[1]
        if (arg === 'max' || arg === 'high') {
            agentRef.current?.setEffort(arg)
        } else {
            setMessages((prev) => [...prev, { role: 'system' as const, content: 'Usage: /effort [max|high]' }])
        }
    }

    const commandContext: CommandContext = useMemo(() => ({
        exit: handleExit,
        clearMessages: handleClearMessages,
        showHelp: handleShowHelp,
        allCommands: () => registry.getAll().map((c) => ({ name: c.name, description: c.description })),
        setMode: handleSetMode,
        getMode: () => mode,
    }), [handleExit, handleClearMessages, handleShowHelp, registry, handleSetMode, mode])

    // ── 渲染 ──
    return (
        <scrollbox stickyScroll={true} stickyStart="bottom" scrollY>
            {/* Welcome / Header */}

            <WelcomeCard cwd={cwd} />
            {/* Messages */}
            {messages.map((msg, i) => (
                <box key={i}><MessageRenderer msg={msg} /></box>
            ))}

            {/* Tool Approval Prompt */}
            {pendingApproval && (
                <ApprovalPrompt
                    data={pendingApproval}
                    onApprove={handleApprove}
                />
            )}

            {/* Input */}
            <InputArea
                agentRef={agentRef}
                registry={registry}
                commandContext={commandContext}
                mode={mode}
                onModeChange={handleSetMode}
                pendingApproval={pendingApproval}
                onApprove={handleApprove}
                messagesLength={messages.length}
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
