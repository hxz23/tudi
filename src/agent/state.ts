// src/agent/state.ts
//
// Agent 状态管理
// - 持有消息列表、token 估算、会话元数据
// - 不依赖 UI，纯数据层

import type { ChatMessage } from '../deepseek/client'

export interface AgentConfig {
    sessionId: string
    cwd: string
    model: string
    title?: string
    createdAt: string
}

export class AgentState {
    readonly config: AgentConfig
    messages: ChatMessage[] = []
    private systemPrompt: string = ''

    constructor(config: AgentConfig) {
        this.config = config
    }

    // ──────────────────────────────────────────────
    // System Prompt
    // ──────────────────────────────────────────────

    setSystemPrompt(prompt: string): void {
        this.systemPrompt = prompt
        // 确保第一条消息是 system
        if (this.messages.length > 0 && this.messages[0]?.role === 'system') {
            this.messages[0] = { role: 'system', content: prompt }
        } else {
            this.messages.unshift({ role: 'system', content: prompt })
        }
    }

    getSystemPrompt(): string {
        return this.systemPrompt
    }

    // ──────────────────────────────────────────────
    // 消息操作
    // ──────────────────────────────────────────────

    pushUser(content: string): ChatMessage {
        const msg: ChatMessage = { role: 'user', content }
        this.messages.push(msg)
        return msg
    }

    pushAssistant(content: string, toolCalls?: any[], reasoningContent?: string): ChatMessage {
        const msg: ChatMessage = {
            role: 'assistant',
            content,
            tool_calls: toolCalls?.length ? toolCalls : undefined,
            reasoning_content: reasoningContent || undefined,
        }
        this.messages.push(msg)
        return msg
    }

    pushTool(content: string, toolCallId: string): ChatMessage {
        const msg: ChatMessage = { role: 'tool', content, tool_call_id: toolCallId }
        this.messages.push(msg)
        return msg
    }

    // ──────────────────────────────────────────────
    // 上下文管理
    // ──────────────────────────────────────────────

    /** 粗估当前 token 数（1 token ≈ 3-4 字符） */
    estimateTokens(): number {
        const json = JSON.stringify(this.messages)
        return Math.ceil(json.length / 3)
    }

    /** 获取最近 N 轮对话（用于 compact） */
    getRecentTurns(n: number): ChatMessage[] {
        // 从后往前找 n 轮（每轮 = user + assistant）
        const turns: ChatMessage[] = []
        let count = 0
        for (let i = this.messages.length - 1; i >= 0 && count < n; i--) {
            turns.unshift(this.messages[i]!)
            if (this.messages[i]!.role === 'user') count++
        }
        return turns
    }

    /** 压缩上下文：保留摘要 + 最近消息 */
    compact(summary: string, recentMessages: ChatMessage[]): void {
        this.messages = [
            { role: 'system', content: `[Conversation summary]\n${summary}` },
            ...recentMessages,
        ]
    }

    /** 从 JSONL 恢复的消息重新加载 */
    hydrate(messages: ChatMessage[]): void {
        this.messages = messages
    }

    /** 获取用于 LLM 请求的消息列表（排除 system 以外的 control 消息） */
    getLLMMessages(): ChatMessage[] {
        return this.messages
    }
}

