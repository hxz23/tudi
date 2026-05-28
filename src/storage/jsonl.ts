// src/storage/jsonl.ts
//
// JSONL 持久化层
// - 只追加（append-only），不修改历史
// - 写入队列 + 批量刷盘，避免高频 I/O
// - compact-boundary 标记上下文压缩点

import { appendFile, readFile, mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import type { ChatMessage } from '../deepseek/client'

// ============================================================
// 类型定义
// ============================================================

export interface SessionMeta {
    sessionId: string
    cwd: string
    title?: string
    createdAt: string
    model?: string
}

export interface JsonlEntry {
    type: 'user' | 'assistant' | 'system' | 'tool' | 'compact-boundary' | 'meta'
    sessionId: string
    content?: string
    tool_call_id?: string
    tool_calls?: any[]             // assistant 消息的工具调用
    reasoning_content?: string     // assistant 消息的思维链
    summary?: string               // compact-boundary 用
    meta?: SessionMeta             // meta 用
    timestamp: number
}

// ============================================================
// JSONL Store
// ============================================================

export class JsonlStore {
    private filePath: string
    private writeQueue: string[] = []
    private draining = false

    constructor(filePath: string) {
        this.filePath = filePath
    }

    // ──────────────────────────────────────────────
    // 写入
    // ──────────────────────────────────────────────

    /** 追加一条 ChatMessage 到 JSONL */
    async append(msg: ChatMessage): Promise<void> {
        const entry: JsonlEntry = {
            type: msg.role as JsonlEntry['type'],
            sessionId: '',
            content: typeof msg.content === 'string'
                ? msg.content
                : JSON.stringify(msg.content),
            tool_call_id: msg.tool_call_id,
            tool_calls: msg.tool_calls,
            reasoning_content: msg.reasoning_content,
            timestamp: Date.now(),
        }
        this.enqueue(JSON.stringify(entry))
    }

    /** 追加会话元数据 */
    async appendSessionMeta(meta: SessionMeta): Promise<void> {
        const entry: JsonlEntry = {
            type: 'meta',
            sessionId: meta.sessionId,
            meta,
            timestamp: Date.now(),
        }
        this.enqueue(JSON.stringify(entry))
    }

    /** 追加压缩边界（compaction 后调用） */
    async appendCompactBoundary(summary: string): Promise<void> {
        const entry: JsonlEntry = {
            type: 'compact-boundary',
            sessionId: '',
            summary,
            timestamp: Date.now(),
        }
        this.enqueue(JSON.stringify(entry))
    }

    /** 强制将写入队列刷到磁盘 */
    async flush(): Promise<void> {
        if (this.writeQueue.length === 0) return
        await this.drainWriteQueue()
    }

    // ──────────────────────────────────────────────
    // 读取
    // ──────────────────────────────────────────────

    /** 从 JSONL 文件加载所有消息（恢复会话用） */
    async load(): Promise<ChatMessage[]> {
        if (!existsSync(this.filePath)) return []

        const content = await readFile(this.filePath, 'utf-8')
        const messages: ChatMessage[] = []

        for (const line of content.split('\n')) {
            if (!line.trim()) continue
            try {
                const entry = JSON.parse(line) as JsonlEntry

                // 遇到 compact-boundary → 截断之前的历史
                if (entry.type === 'compact-boundary') {
                    messages.length = 0
                    if (entry.summary) {
                        messages.push({
                            role: 'system',
                            content: `[Previous conversation summary]\n${entry.summary}`,
                        })
                    }
                    continue
                }

                // 跳过 meta
                if (entry.type === 'meta') continue

                // 还原消息
                messages.push({
                    role: entry.type,
                    content: entry.content ?? '',
                    tool_call_id: entry.tool_call_id,
                    tool_calls: entry.tool_calls,
                    reasoning_content: entry.reasoning_content,
                })
            } catch {
                // 跳过损坏的行
            }
        }

        return messages
    }

    // ──────────────────────────────────────────────
    // 内部：写入队列
    // ──────────────────────────────────────────────

    private enqueue(line: string): void {
        this.writeQueue.push(line)
        // 异步触发刷盘，不阻塞调用方
        this.drainWriteQueue()
    }

    private async drainWriteQueue(): Promise<void> {
        if (this.draining || this.writeQueue.length === 0) return
        this.draining = true

        // 确保目录存在
        const dir = dirname(this.filePath)
        if (!existsSync(dir)) {
            await mkdir(dir, { recursive: true })
        }

        while (this.writeQueue.length > 0) {
            // 每批最多 100 条，单批不超过 50MB
            const batch: string[] = []
            let batchSize = 0
            while (this.writeQueue.length > 0 && batch.length < 100 && batchSize < 50 * 1024 * 1024) {
                const item = this.writeQueue.shift()!
                batch.push(item)
                batchSize += item.length
            }
            const data = batch.join('\n') + '\n'
            await appendFile(this.filePath, data, { mode: 0o600 })
        }

        this.draining = false
    }

    // ──────────────────────────────────────────────
    // 工具方法
    // ──────────────────────────────────────────────

    /** 获取默认的 sessions 目录 */
    static defaultSessionsDir(): string {
        return join(homedir(), '.tudi', 'sessions')
    }

    /** 生成 JSONL 文件路径 */
    static buildPath(sessionId: string, cwd: string): string {
        const dir = join(
            JsonlStore.defaultSessionsDir(),
            sanitizePath(cwd),
            sessionId,
        )
        return join(dir, 'messages.jsonl')
    }

    getFilePath(): string {
        return this.filePath
    }
}

// ============================================================
// 工具函数
// ============================================================

/** 把文件路径变成安全的目录名 */
function sanitizePath(path: string): string {
    return path
        .replace(/^\//, '')                    // 去掉开头的 /
        .replace(/[^a-zA-Z0-9._-]/g, '_')     // 特殊字符替换为 _
        .replace(/_+/g, '_')                   // 多个 _ 合并
        .replace(/^_|_$/g, '')                 // 去掉首尾 _
}
