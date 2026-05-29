
// src/agent/agent.ts
//
// Agent —— 会话生命周期管理者
//
// 职责：
// 1. 管理会话状态（messages、config）
// 2. 编排 turn（每次用户发消息 → runTurn → 持久化）
// 3. 上下文压缩（compact）
// 4. 与 UI 层通过 bus.ts 通信

import { randomUUID } from 'node:crypto'
import { DeepSeekClient, type ChatMessage } from '../deepseek/client'
import { JsonlStore } from '../storage/jsonl'
import { AgentState, type AgentConfig } from './state'
import { ContextBuilder } from './context'
import { runTurn } from './turn'
import { createToolRegistry, executeTool, SkillRegistry } from './tools'
import { MCPClientManager } from './tools/mcp'
import { bus } from '../bus/bus'
import { getApiKey, getBaseUrl, getModel, getDefaultMode, getMCPServers, getThinking, getReasoningEffort } from '../config'
import type { AgentMode } from './mode'
import type { TurnOptions } from './turn'

// ============================================================
// 配置
// ============================================================

const MAX_CONTEXT_TOKENS = 100_000
const COMPACT_KEEP_TURNS = 6  // compact 时保留最近 N 轮

// ============================================================
// Agent
// ============================================================

export class Agent {
    readonly sessionId: string
    readonly cwd: string

    private client: DeepSeekClient
    private store: JsonlStore
    private state: AgentState
    private running = false
    private toolRegistry = createToolRegistry()
    private execTool = executeTool(this.toolRegistry)
    private mode: AgentMode = (getDefaultMode() as AgentMode) || 'agent'
    private thinking: 'enabled' | 'disabled' = getThinking()
    private reasoningEffort: 'max' | 'high' = getReasoningEffort()
    private mcpManager = new MCPClientManager()

    constructor(cwd: string, sessionId?: string) {
        this.sessionId = sessionId ?? randomUUID()
        this.cwd = cwd

        const apiKey = getApiKey()
        const baseUrl = getBaseUrl()
        this.client = new DeepSeekClient(apiKey, baseUrl)

        const jsonlPath = JsonlStore.buildPath(this.sessionId, cwd)
        this.store = new JsonlStore(jsonlPath)

        this.state = new AgentState({
            sessionId: this.sessionId,
            cwd,
            model: getModel(),
            createdAt: new Date().toISOString(),
        })
    }

    // ──────────────────────────────────────────────
    // 生命周期
    // ──────────────────────────────────────────────

    /** 启动新会话 */
    async start(): Promise<void> {
        // Load skills before building system prompt (skills may influence context)
        const skillRegistry = new SkillRegistry(this.cwd)
        await skillRegistry.load()
        if (skillRegistry.size > 0) {
            this.toolRegistry = createToolRegistry(skillRegistry)
            this.execTool = executeTool(this.toolRegistry)
        }

        // Connect MCP servers
        const mcpConfigs = getMCPServers()
        if (mcpConfigs.length > 0) {
            await this.mcpManager.connectAll(mcpConfigs)
            const mcpTools = this.mcpManager.getTools()
            if (mcpTools.length > 0) {
                this.toolRegistry.registerAll(mcpTools)
                this.execTool = executeTool(this.toolRegistry)
            }
        }

        const ctx = new ContextBuilder(this.cwd)
        const systemPrompt = await ctx.build()
        this.state.setSystemPrompt(systemPrompt)

        await this.store.appendSessionMeta({
            sessionId: this.sessionId,
            cwd: this.cwd,
            createdAt: this.state.config.createdAt,
            model: this.state.config.model,
        })

        bus.emit('session:start', this.sessionId)
    }

    /** 从 JSONL 恢复会话 */
    async resume(): Promise<void> {
        const messages = await this.store.load()
        this.state.hydrate(messages)
        bus.emit('session:resume', this.sessionId)
    }

    /** 结束会话 */
    async end(): Promise<void> {
        await this.mcpManager.disconnectAll()
        await this.store.flush()
        bus.emit('session:end', this.sessionId)
    }

    // ──────────────────────────────────────────────
    // 核心：用户发消息
    // ──────────────────────────────────────────────

    async send(userInput: string): Promise<void> {
        if (this.running) {
            bus.emit('error', new Error('Agent is already processing a turn'))
            return
        }

        this.running = true
        bus.emit('turn:start')

        try {
            // 1. 追加用户消息
            const userMsg = this.state.pushUser(userInput)
            await this.store.append(userMsg)
            bus.emit('message:add', userMsg)

            // 2. 构建 TurnOptions
            const turnOptions: TurnOptions = {
                mode: this.mode,
                isReadOnly: (name) => this.toolRegistry.isReadOnly(name),
                onApprove: (name, input) => this.requestApproval(name, input),
                thinking: this.thinking,
                reasoningEffort: this.reasoningEffort,
            }

            // 3. 根据模式过滤工具
            const toolDefs = this.mode === 'plan'
                ? this.toolRegistry.getToolDefs({ readOnly: true })
                : this.toolRegistry.getToolDefs()

            // 4. 执行 agent turn
            await runTurn(
                this.client,
                this.state.messages,
                toolDefs,
                this.cwd,
                this.execTool,
                turnOptions,
            )

            // 3. 持久化本轮新增消息
            await this.store.flush()

            // 4. 上下文压缩
            if (this.state.estimateTokens() > MAX_CONTEXT_TOKENS) {
                await this.compact()
            }
        } catch (err: any) {
            bus.emit('error', err instanceof Error ? err : new Error(String(err)))
        } finally {
            this.running = false
            bus.emit('turn:done')
        }
    }

    // ──────────────────────────────────────────────
    // 上下文压缩
    // ──────────────────────────────────────────────

    private async compact(): Promise<void> {
        const recentMessages = this.state.getRecentTurns(COMPACT_KEEP_TURNS)
        const oldMessages = this.state.messages.slice(0, -recentMessages.length)

        if (oldMessages.length === 0) return

        // 让 LLM 总结历史
        const summary = await this.client.chat({
            model: this.state.config.model,
            messages: [
                {
                    role: 'system',
                    content: 'Summarize the following conversation concisely. Preserve: key decisions, file changes made, errors encountered and fixes applied, and any important context for continuing the task.',
                },
                {
                    role: 'user',
                    content: JSON.stringify(oldMessages.slice(1)), // 跳过 system prompt
                },
            ],
        })

        // 替换消息列表
        const summaryText = typeof summary.content === 'string' ? summary.content : JSON.stringify(summary.content)
        this.state.compact(summaryText, recentMessages)
        await this.store.appendCompactBoundary(summaryText)

        bus.emit('context:compact', this.state.estimateTokens())
    }

    // ──────────────────────────────────────────────
    // 模式管理
    // ──────────────────────────────────────────────

    setMode(mode: AgentMode): void {
        this.mode = mode
    }

    getMode(): AgentMode {
        return this.mode
    }

    setThinking(on: boolean): void {
        this.thinking = on ? 'enabled' : 'disabled'
    }

    setEffort(effort: 'max' | 'high'): void {
        this.reasoningEffort = effort
    }

    private requestApproval(name: string, input: string): Promise<boolean> {
        return new Promise((resolve) => {
            let settled = false
            const wrap = (approved: boolean) => {
                if (settled) return
                settled = true
                clearTimeout(timeout)
                resolve(approved)
            }
            const timeout = setTimeout(() => wrap(false), 120_000)
            this.pendingApproval = { resolve: wrap, timeout }

            // Notify UI
            const parsed = (() => { try { return JSON.parse(input) } catch { return {} } })()
            bus.emit('tool:approve', { name, input: JSON.stringify(parsed, null, 2) })
        })
    }

    approveCurrent(approved: boolean): void {
        this.pendingApproval?.resolve(approved)
        this.pendingApproval = undefined
    }

    get pendingTool(): string | null {
        return this.pendingApproval ? 'pending' : null
    }

    private pendingApproval?: { resolve: (v: boolean) => void; timeout: ReturnType<typeof setTimeout> }

    // ──────────────────────────────────────────────
    // 状态查询
    // ──────────────────────────────────────────────

    isRunning(): boolean {
        return this.running
    }

    getMessages(): ChatMessage[] {
        return [...this.state.messages]
    }

    getSessionId(): string {
        return this.sessionId
    }
}
