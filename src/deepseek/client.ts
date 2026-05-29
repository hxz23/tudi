// src/deepseek/client.ts
//
// DeepSeek API 客户端，接口对标 OpenAI SDK
// DeepSeek API 完全兼容 OpenAI chat/completions 格式
// 唯一差异：deepseek-reasoner 会额外返回 reasoning_content

// ============================================================
// 类型定义
// ============================================================

export interface ChatMessage {
    role: 'system' | 'user' | 'assistant' | 'tool'
    content: string | ContentBlock[]
    tool_call_id?: string           // role=tool 时
    tool_calls?: ToolCall[]         // role=assistant 时
    reasoning_content?: string      // role=assistant 时，thinking mode 的思维链
}

export interface ToolCall {
    id: string
    type: 'function'
    function: { name: string; arguments: string }
}

export interface ContentBlock {
    type: 'text' | 'tool_use' | 'tool_result'
    text?: string
    id?: string
    name?: string
    input?: Record<string, unknown>
    tool_use_id?: string
    content?: string
}

export interface ChatCompletionOptions {
    model: string
    messages: ChatMessage[]
    tools?: ToolDef[]
    max_tokens?: number
    stream?: boolean
    stop?: string[]
    thinking?: { type: 'enabled' | 'disabled' }
    reasoning_effort?: 'max' | 'high'
}

export interface ToolDef {
    type: 'function'
    function: {
        name: string
        description: string
        parameters: Record<string, unknown>  // JSON Schema
    }
}

/** 流式 chunk 的类型 */
export interface StreamDelta {
    type: 'content' | 'tool_calls' | 'reasoning'
    content?: string
    toolCalls?: any[]
    reasoning?: string
}

// ============================================================
// 客户端
// ============================================================

export class DeepSeekClient {
    private baseUrl: string
    private apiKey: string

    constructor(apiKey: string, baseUrl = 'https://api.deepseek.com') {
        this.apiKey = apiKey
        this.baseUrl = baseUrl
    }

    /** 非流式请求 */
    async chat(options: ChatCompletionOptions): Promise<ChatMessage> {
        const res = await fetch(`${this.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`,
            },
            body: JSON.stringify({
                model: options.model,
                messages: options.messages,
                tools: options.tools,
                max_tokens: options.max_tokens,
                thinking: options.thinking,
                stream: false,
            }),
        })

        if (!res.ok) {
            const err = await res.text()
            throw new Error(`DeepSeek API ${res.status}: ${err}`)
        }

        const data = await res.json() as any
        return data.choices[0].message
    }

    /** 流式请求——返回 AsyncGenerator<StreamDelta> */
    async *streamChat(options: ChatCompletionOptions): AsyncGenerator<StreamDelta> {
        const res = await fetch(`${this.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`,
            },
            body: JSON.stringify({
                model: options.model,
                messages: options.messages,
                tools: options.tools,
                max_tokens: options.max_tokens,
                thinking: options.thinking,
                stream: true,
            }),
        })

        if (!res.ok || !res.body) {
            const errText = res.ok ? 'No response body' : await res.text()
            throw new Error(`DeepSeek API ${res.status}: ${errText}`)
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() ?? ''

            for (const line of lines) {
                const trimmed = line.trim()
                if (!trimmed || !trimmed.startsWith('data: ')) continue
                const data = trimmed.slice(6)
                if (data === '[DONE]') return

                try {
                    const parsed = JSON.parse(data) as any
                    const delta = parsed.choices?.[0]?.delta
                    if (!delta) continue

                    // deepseek-reasoner 的思考过程
                    if (delta.reasoning_content) {
                        yield { type: 'reasoning', reasoning: delta.reasoning_content }
                    }

                    // 正文内容
                    if (delta.content) {
                        yield { type: 'content', content: delta.content }
                    }

                    // 工具调用
                    if (delta.tool_calls) {
                        yield { type: 'tool_calls', toolCalls: delta.tool_calls }
                    }
                } catch {
                    // 跳过解析失败的行
                }
            }
        }
    }
}
