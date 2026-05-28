// src/agent/tools/executor.ts
//
// 工具执行系统
// - 每个工具 = ToolDefinition（JSON Schema 描述 + handler 函数）
// - 统一注册，统一执行入口
// - 未来可通过 MCP 扩展外部工具

import { execSync } from 'node:child_process'
import { readFile, writeFile, stat, readdir, copyFile, rm, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve, basename, dirname, extname } from 'node:path'
import type { ToolDef } from '../../deepseek/client'

// ============================================================
// 工具定义接口
// ============================================================

export interface ToolDefinition {
    def: ToolDef
    handler: (input: any, cwd: string) => Promise<string>
}

// ============================================================
// Read 工具
// ============================================================

export const ReadTool: ToolDefinition = {
    def: {
        type: 'function',
        function: {
            name: 'Read',
            description: '读取文件内容。返回带行号的文本。',
            parameters: {
                type: 'object',
                properties: {
                    path: {
                        type: 'string',
                        description: '文件的绝对路径或相对于 cwd 的路径',
                    },
                    offset: {
                        type: 'number',
                        description: '起始行号（从 1 开始），用于读取大文件的部分内容',
                    },
                    limit: {
                        type: 'number',
                        description: '读取的最大行数，默认 2000',
                    },
                },
                required: ['path'],
            },
        },
    },
    handler: async (input: { path: string; offset?: number; limit?: number }, cwd: string): Promise<string> => {
        const filePath = resolvePath(input.path, cwd)
        if (!existsSync(filePath)) return `Error: File not found: ${filePath}`

        const content = await readFile(filePath, 'utf-8')
        const lines = content.split('\n')
        const start = (input.offset ?? 1) - 1
        const end = input.limit ? start + input.limit : lines.length
        const sliced = lines.slice(start, end)

        // 加行号
        const numbered = sliced
            .map((line, i) => `${String(start + i + 1).padStart(4)}  ${line}`)
            .join('\n')

        const s = await stat(filePath)
        const totalLines = lines.length
        const range = input.offset || input.limit
            ? ` (lines ${start + 1}-${Math.min(end, totalLines)} of ${totalLines})`
            : ''

        return `File: ${filePath} (${s.size} bytes)${range}\n\n${numbered}`
    },
}

// ============================================================
// Write 工具
// ============================================================

export const WriteTool: ToolDefinition = {
    def: {
        type: 'function',
        function: {
            name: 'Write',
            description: '将内容写入文件。如果文件已存在则覆盖。会自动创建父目录。',
            parameters: {
                type: 'object',
                properties: {
                    path: { type: 'string', description: '文件路径' },
                    content: { type: 'string', description: '要写入的内容' },
                },
                required: ['path', 'content'],
            },
        },
    },
    handler: async (input: { path: string; content: string }): Promise<string> => {
        const filePath = resolvePath(input.path, process.cwd())
        const dir = dirname(filePath)
        if (!existsSync(dir)) {
            await mkdir(dir, { recursive: true })
        }
        await writeFile(filePath, input.content, 'utf-8')
        return `Successfully wrote ${Buffer.byteLength(input.content)} bytes to ${filePath}`
    },
}

// ============================================================
// Edit 工具
// ============================================================

export const EditTool: ToolDefinition = {
    def: {
        type: 'function',
        function: {
            name: 'Edit',
            description: '对文件进行精确的字符串替换。需要提供 old_string（要被替换的原文）和 new_string（替换后的文本）。',
            parameters: {
                type: 'object',
                properties: {
                    path: { type: 'string', description: '文件路径' },
                    old_string: { type: 'string', description: '要被替换的原始文本（必须精确匹配）' },
                    new_string: { type: 'string', description: '替换后的新文本' },
                },
                required: ['path', 'old_string', 'new_string'],
            },
        },
    },
    handler: async (input: { path: string; old_string: string; new_string: string }, cwd: string): Promise<string> => {
        const filePath = resolvePath(input.path, cwd)
        if (!existsSync(filePath)) return `Error: File not found: ${filePath}`

        const content = await readFile(filePath, 'utf-8')
        const index = content.indexOf(input.old_string)
        if (index === -1) {
            return `Error: old_string not found in ${filePath}. Make sure it matches exactly (including whitespace).`
        }

        // 检查是否唯一
        const secondIndex = content.indexOf(input.old_string, index + 1)
        if (secondIndex !== -1) {
            return `Error: old_string found ${content.split(input.old_string).length - 1} times in ${filePath}. Provide more context to make it unique, or use replace_all.`
        }

        const newContent = content.replace(input.old_string, input.new_string)
        await writeFile(filePath, newContent, 'utf-8')
        return `Successfully edited ${filePath}`
    },
}

// ============================================================
// Bash 工具
// ============================================================

export const BashTool: ToolDefinition = {
    def: {
        type: 'function',
        function: {
            name: 'Bash',
            description: '在终端执行 shell 命令并返回输出。用于运行构建、测试、git 等命令。',
            parameters: {
                type: 'object',
                properties: {
                    command: { type: 'string', description: '要执行的 shell 命令' },
                    timeout: { type: 'number', description: '超时时间（毫秒），默认 30000' },
                },
                required: ['command'],
            },
        },
    },
    handler: async (input: { command: string; timeout?: number }, cwd: string): Promise<string> => {
        const timeout = input.timeout ?? 30000
        try {
            const output = execSync(input.command, {
                cwd,
                timeout,
                encoding: 'utf-8',
                maxBuffer: 1024 * 1024, // 1MB
                stdio: ['pipe', 'pipe', 'pipe'],
            })
            return output.trim() || '(no output)'
        } catch (err: any) {
            const stderr = err.stderr?.trim()
            const msg = stderr ? stderr : err.message
            return `Command failed (exit code ${err.status ?? 1}):\n${msg}`
        }
    },
}

// ============================================================
// Glob 工具
// ============================================================

export const GlobTool: ToolDefinition = {
    def: {
        type: 'function',
        function: {
            name: 'Glob',
            description: '使用 glob 模式搜索匹配的文件路径。',
            parameters: {
                type: 'object',
                properties: {
                    pattern: { type: 'string', description: 'glob 模式，如 **/*.ts' },
                    cwd: { type: 'string', description: '搜索的根目录，默认为当前工作目录' },
                },
                required: ['pattern'],
            },
        },
    },
    handler: async (input: { pattern: string; cwd?: string }, cwd: string): Promise<string> => {
        const searchDir = input.cwd ? resolvePath(input.cwd, cwd) : cwd
        // 使用 Bun 内建 Glob
        const { Glob } = await import('bun')
        const g = new Glob(input.pattern)
        const files: string[] = []
        for await (const file of g.scan({ cwd: searchDir, dot: false })) {
            if (file.includes('node_modules')) continue
            files.push(resolve(searchDir, file))
            if (files.length >= 200) break
        }
        return files.length > 0 ? files.join('\n') : 'No files found.'
    },
}

// ============================================================
// ListFiles 工具
// ============================================================

export const ListFilesTool: ToolDefinition = {
    def: {
        type: 'function',
        function: {
            name: 'ListFiles',
            description: '列出目录下的文件和子目录。',
            parameters: {
                type: 'object',
                properties: {
                    path: { type: 'string', description: '目录路径，默认为 cwd' },
                },
            },
        },
    },
    handler: async (input: { path?: string }, cwd: string): Promise<string> => {
        const dir = input.path ? resolvePath(input.path, cwd) : cwd
        if (!existsSync(dir)) return `Error: Directory not found: ${dir}`

        const entries = await readdir(dir, { withFileTypes: true })
        const names = entries
            .map((e) => e.isDirectory() ? `${e.name}/` : e.name)
            .sort()
        return names.join('\n')
    },
}

// ============================================================
// 工具注册表
// ============================================================

const toolRegistry = new Map<string, ToolDefinition>()

const builtinTools: ToolDefinition[] = [
    ReadTool,
    WriteTool,
    EditTool,
    BashTool,
    GlobTool,
    ListFilesTool,
]

builtinTools.forEach((t) => {
    toolRegistry.set(t.def.function.name, t)
})

// ============================================================
// 公开 API
// ============================================================

/** 执行工具调用 */
export async function executeTool(
    toolName: string,
    toolInput: string,  // JSON string
    cwd: string,
): Promise<string> {
    const tool = toolRegistry.get(toolName)
    if (!tool) {
        return `Error: Unknown tool "${toolName}". Available: ${[...toolRegistry.keys()].join(', ')}`
    }

    let input: any
    try {
        input = JSON.parse(toolInput)
    } catch {
        return `Error: Failed to parse tool input JSON: ${toolInput}`
    }

    return tool.handler(input, cwd)
}

/** 获取所有已注册工具的 JSON Schema 定义（传给 LLM） */
export function getAllToolDefs(): ToolDef[] {
    return Array.from(toolRegistry.values()).map((t) => t.def)
}

/** 获取已注册的工具名列表 */
export function getToolNames(): string[] {
    return [...toolRegistry.keys()]
}

// ============================================================
// 工具函数
// ============================================================

function resolvePath(path: string, cwd: string): string {
    if (path.startsWith('/')) return path
    return join(cwd, path)
}
