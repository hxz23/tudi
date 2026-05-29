// src/bus.ts
import { EventEmitter } from 'node:events'
import type { ChatMessage } from '../deepseek/client'

// ============================================================
// 1. 定义所有事件类型（集中管理，编译期检查）
// ============================================================

export interface ToolStartData {
    name: string
    input?: Record<string, unknown>
}

export interface ToolEndData {
    name: string
    output?: string
    error?: string
}

export interface ToolApproveData {
    name: string
    input: string
}

export type MessageData = ChatMessage
// export interface MessageData {
//     role: 'user' | 'assistant' | 'system' | 'tool'
//     content: string
//     toolCalls?: unknown[]
// }

export type Events = {
    // --- Session ---
    'session:start': (sessionId: string) => void
    'session:resume': (sessionId: string) => void
    'session:end': (sessionId: string) => void
    'message:complete': (msg: MessageData) => void  // 新增

    // --- Messages ---
    'message:add': (msg: MessageData) => void
    'message:delta': (text: string) => void
    'message:done': (msg: MessageData) => void

    // --- Tools ---
    'tool:start': (data: ToolStartData) => void
    'tool:end': (data: ToolEndData) => void
    'tool:approve': (data: ToolApproveData) => void

    // --- Agent ---
    'turn:start': () => void
    'turn:done': () => void
    'thinking': (text: string) => void           // deepseek-reasoner
    'error': (err: Error) => void

    // --- Context ---
    'context:compact': (tokenCount: number) => void
}

// ============================================================
// 2. 类型安全的 EventEmitter
// ============================================================

class TypedEventEmitter extends EventEmitter {
    override on<K extends keyof Events>(event: K, fn: Events[K]): this {
        return super.on(event, fn as (...args: any[]) => void)
    }

    override once<K extends keyof Events>(event: K, fn: Events[K]): this {
        return super.once(event, fn as (...args: any[]) => void)
    }

    override emit<K extends keyof Events>(
        event: K,
        ...args: Parameters<Events[K]>
    ): boolean {
        return super.emit(event, ...args)
    }

    override off<K extends keyof Events>(event: K, fn: Events[K]): this {
        return super.off(event, fn as (...args: any[]) => void)
    }

    /** 等待某个事件触发一次（用于权限确认等异步场景） */
    /** 等待某个事件触发一次 */
    waitFor<K extends keyof Events>(event: K): Promise<Parameters<Events[K]>> {
        return new Promise((resolve) => {
            const handler = (...args: any[]) => {
                resolve(args as unknown as Parameters<Events[K]>)
            }
            super.once(event as string, handler)
        })
    }

}

// ============================================================
// 3. 全局单例
// ============================================================

export const bus = new TypedEventEmitter()

// 开发环境：打印所有事件，方便调试
if (process.env.NODE_ENV === 'development') {
    bus.on('session:start', (id) => console.debug('[bus] session:start', id))
    bus.on('tool:start', (d) => console.debug('[bus] tool:start', d.name))
    bus.on('tool:end', (d) => console.debug('[bus] tool:end', d.name))
    bus.on('error', (e) => console.error('[bus] error', e.message))
}
