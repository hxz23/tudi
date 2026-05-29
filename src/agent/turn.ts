// src/agent/turn.ts
//
// Agent Turn —— 一次完整的 "思考 → 行动 → 回复" 循环
//
// 一个 turn 可能包含多次 LLM 调用：
//   用户消息 → LLM 思考 → 调工具 → 拿结果 → LLM 再思考 → ... → 最终回复
//
// turn 不知道持久化和 UI 的存在，只负责：
// 1. 调 LLM
// 2. 如果 LLM 要调工具，执行工具并把结果喂回去
// 3. 直到 LLM 不再要调工具，返回最终回复

import { DeepSeekClient, type ChatMessage, type ToolDef } from '../deepseek/client'
import { bus } from '../bus/bus'
import { getModel } from '../config'
import type { AgentMode } from './mode'

// ============================================================
// 配置
// ============================================================

const MAX_ITERATIONS = 20  // 单次 turn 最大迭代次数，防止无限循环

// ============================================================
// Turn Options
// ============================================================

export interface TurnOptions {
  mode: AgentMode
  isReadOnly: (name: string) => boolean
  onApprove: (name: string, input: string) => Promise<boolean>
  thinking: 'enabled' | 'disabled'
  reasoningEffort: 'max' | 'high'
}

// ============================================================
// Tool Call 累积器
// ============================================================

interface PendingToolCall {
    id: string
    name: string
    arguments: string
    argumentsSoFar: string
}

// ============================================================
// Turn 执行
// ============================================================

/**
 * 执行一次完整的 Agent Turn
 *
 * @param client   - DeepSeek 客户端
 * @param messages - 消息数组引用（会在原数组上追加）
 * @param tools    - 可用工具列表
 * @param cwd      - 工作目录
 */
export async function runTurn(
    client: DeepSeekClient,
    messages: ChatMessage[],
    tools: ToolDef[],
    cwd: string,
    executeTool: (toolName: string, toolInput: string, cwd: string) => Promise<string>,
    options: TurnOptions,
): Promise<void> {
    let iterations = 0

    while (iterations++ < MAX_ITERATIONS) {
        // 1. 调用 LLM（流式）
        const result = await callLLMStreaming(client, messages, tools, options)

        // 2. 构造 assistant 消息（含 reasoning_content）
        //    thinking mode 下，有 tool_calls 时 reasoning_content 必须传回，
        //    否则下次请求会 400。无条件保留 reasoning_content 以兼容器。
        const assistantMsg: ChatMessage = {
            role: 'assistant',
            content: result.content || '',
            tool_calls: result.toolCalls.length > 0 ? result.toolCalls : undefined,
            reasoning_content: result.reasoningContent || undefined,
        }
        messages.push(assistantMsg)

        // 3. 没有 tool_calls → turn 结束
        if (result.toolCalls.length === 0) {
            bus.emit('message:done', assistantMsg)
            return
        }

        // 4. 有 tool_calls → 逐个执行
        for (const tc of result.toolCalls) {
            const toolName = tc.function.name
            const toolInput = tc.function.arguments

            // agent mode: approve any tool that modifies the filesystem
            if (options.mode === 'agent' && !options.isReadOnly(toolName)) {
                const approved = await options.onApprove(toolName, toolInput)
                if (!approved) {
                    bus.emit('tool:end', { name: toolName, output: 'User denied tool execution.' })
                    messages.push({
                        role: 'tool',
                        content: 'User denied tool execution.',
                        tool_call_id: tc.id,
                    })
                    continue
                }
            }

            bus.emit('tool:start', { name: toolName, input: JSON.parse(toolInput) })

            const output = await executeTool(toolName, toolInput, cwd)

            bus.emit('tool:end', { name: toolName, output })

            // 把工具结果追加到 messages
            messages.push({
                role: 'tool',
                content: output,
                tool_call_id: tc.id,
            })
        }

        // 5. 继续循环，带着工具结果再次调 LLM
    }

    // 超过最大迭代次数
    bus.emit('error', new Error(`Agent loop exceeded max iterations (${MAX_ITERATIONS})`))
}

// ============================================================
// 内部：流式 LLM 调用
// ============================================================

interface LLMResult {
    content: string
    reasoningContent: string
    toolCalls: any[]
}

async function callLLMStreaming(
    client: DeepSeekClient,
    messages: ChatMessage[],
    tools: ToolDef[],
    options: TurnOptions,
): Promise<LLMResult> {
    let content = ''
    let reasoningContent = ''
    const toolCallsMap = new Map<number, PendingToolCall>()

    for await (const delta of client.streamChat({
        model: getModel(),
        messages,
        tools: tools.length > 0 ? tools : undefined,
        thinking: { type: options.thinking },
        reasoning_effort: options.reasoningEffort,
    })) {
        switch (delta.type) {
            case 'content':
                content += delta.content ?? ''
                bus.emit('message:delta', delta.content ?? '')
                break

            case 'reasoning':
                reasoningContent += delta.reasoning ?? ''
                bus.emit('thinking', delta.reasoning ?? '')
                break

            case 'tool_calls':
                // DeepSeek 流式 tool_calls 是分片到达的，需要累积
                for (const tc of delta.toolCalls ?? []) {
                    const idx = tc.index ?? 0
                    if (!toolCallsMap.has(idx)) {
                        toolCallsMap.set(idx, {
                            id: tc.id ?? '',
                            name: tc.function?.name ?? '',
                            arguments: '',
                            argumentsSoFar: '',
                        })
                    }
                    const pending = toolCallsMap.get(idx)!
                    if (tc.id) pending.id = tc.id
                    if (tc.function?.name) pending.name = tc.function.name
                    if (tc.function?.arguments) {
                        pending.arguments += tc.function.arguments
                    }
                }
                break
        }
    }

    // 把累积的 tool calls 转成最终格式
    const toolCalls = Array.from(toolCallsMap.entries())
        .sort(([a], [b]) => a - b)
        .map(([, tc]) => ({
            id: tc.id,
            type: 'function' as const,
            function: {
                name: tc.name,
                arguments: tc.arguments,
            },
        }))

    return { content, reasoningContent, toolCalls }
}
