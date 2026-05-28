// src/agent/context.ts
//
// System Prompt 构建
// - 读取项目配置（CLAUDE.md / .tudi.md）
// - 注入工作目录、日期、git 信息
// - 动态上下文（文件树等）

import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execSync } from 'node:child_process'

// ============================================================
// Context Builder
// ============================================================

export class ContextBuilder {
    private cwd: string

    constructor(cwd: string) {
        this.cwd = cwd
    }

    /** 构建完整的 system prompt */
    async build(): Promise<string> {
        const parts: string[] = []

        // 1. 基础角色定义
        parts.push(BASIC_SYSTEM_PROMPT)

        // 2. 项目配置文件
        const projectContext = await this.loadProjectContext()
        if (projectContext) {
            parts.push(`\n## Project Context\n\n${projectContext}`)
        }

        // 3. 工作目录和日期
        parts.push(`\n## Environment\n`)
        parts.push(`- Working directory: ${this.cwd}`)
        parts.push(`- Current date: ${new Date().toISOString().split('T')[0]}`)

        // 4. Git 信息
        const gitInfo = this.getGitInfo()
        if (gitInfo) {
            parts.push(`\n## Git Status\n${gitInfo}`)
        }

        return parts.join('\n')
    }

    // ──────────────────────────────────────────────
    // 项目配置
    // ──────────────────────────────────────────────

    private async loadProjectContext(): Promise<string | null> {
        // 按优先级尝试读取配置文件
        const configFiles = [
            join(this.cwd, '.tudi.md'),
            join(this.cwd, 'CLAUDE.md'),
            join(this.cwd, '.claude', 'CLAUDE.md'),
        ]

        for (const file of configFiles) {
            if (existsSync(file)) {
                try {
                    const content = await readFile(file, 'utf-8')
                    return content.trim()
                } catch {
                    // 跳过读取失败的文件
                }
            }
        }

        return null
    }

    // ──────────────────────────────────────────────
    // Git 信息
    // ──────────────────────────────────────────────

    private getGitInfo(): string | null {
        try {
            const branch = execSync('git rev-parse --abbrev-ref HEAD', {
                cwd: this.cwd,
                encoding: 'utf-8',
                timeout: 3000,
            }).trim()

            const status = execSync('git status --short', {
                cwd: this.cwd,
                encoding: 'utf-8',
                timeout: 3000,
            }).trim()

            const parts = [`- Branch: ${branch}`]
            if (status) {
                const lines = status.split('\n')
                parts.push(`- Changed files (${lines.length}): ${lines.slice(0, 10).join(', ')}${lines.length > 10 ? '...' : ''}`)
            }
            return parts.join('\n')
        } catch {
            return null
        }
    }
}

// ============================================================
// 基础 System Prompt
// ============================================================

const BASIC_SYSTEM_PROMPT = `You are TuDi, a CLI coding assistant powered by DeepSeek.

## Core Capabilities
- Read, write, and edit files
- Execute shell commands
- Search for files and content
- Understand and modify codebases

## Guidelines
- Be concise and direct
- Use tools to gather information before answering
- When modifying code, explain what you changed and why
- Ask for clarification when the request is ambiguous
- Prefer reading files before editing them`
