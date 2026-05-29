// src/config.ts
//
// 从 ~/.tudi/setting.json 读取配置，不存在则自动创建默认文件。
// config 文件为主，process.env 为 fallback。

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface MCPServerConfig {
    name: string
    command: string
    args?: string[]
    env?: Record<string, string>
}

interface TudiSettings {
    default_mode: 'agent' | 'plan' | 'yolo'
    mcp_servers: MCPServerConfig[]
    env: {
        DEEPSEEK_AUTH_TOKEN: string
        DEEPSEEK_BASE_URL: string
        DEEPSEEK_MODEL: string
    }
}

const CONFIG_DIR = join(homedir(), '.tudi')
const CONFIG_PATH = join(CONFIG_DIR, 'setting.json')

const DEFAULT_SETTINGS: TudiSettings = {
    default_mode: 'agent',
    mcp_servers: [],
    env: {
        DEEPSEEK_AUTH_TOKEN: '',
        DEEPSEEK_BASE_URL: 'https://api.deepseek.com',
        DEEPSEEK_MODEL: 'deepseek-chat',
    },
}

function loadSettings(): TudiSettings {
    try {
        const raw = readFileSync(CONFIG_PATH, 'utf-8')
        const parsed = JSON.parse(raw)
        return {
            default_mode: parsed.default_mode || DEFAULT_SETTINGS.default_mode,
            mcp_servers: parsed.mcp_servers || [],
            env: {
                DEEPSEEK_AUTH_TOKEN: parsed.env?.DEEPSEEK_AUTH_TOKEN ?? '',
                DEEPSEEK_BASE_URL: parsed.env?.DEEPSEEK_BASE_URL || DEFAULT_SETTINGS.env.DEEPSEEK_BASE_URL,
                DEEPSEEK_MODEL: parsed.env?.DEEPSEEK_MODEL || DEFAULT_SETTINGS.env.DEEPSEEK_MODEL,
            },
        }
    } catch {
        if (!existsSync(CONFIG_DIR)) {
            mkdirSync(CONFIG_DIR, { recursive: true })
        }
        writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_SETTINGS, null, 2) + '\n')
        return DEFAULT_SETTINGS
    }
}

const settings = loadSettings()

export function getApiKey(): string {
    return settings.env.DEEPSEEK_AUTH_TOKEN || process.env.DEEPSEEK_API_KEY || ''
}

export function getBaseUrl(): string {
    return settings.env.DEEPSEEK_BASE_URL || process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com'
}

export function getModel(): string {
    return settings.env.DEEPSEEK_MODEL || process.env.TUDI_MODEL || 'deepseek-chat'
}

export function getDefaultMode(): string {
    return settings.default_mode || 'agent'
}

export function getMCPServers(): MCPServerConfig[] {
    return settings.mcp_servers || []
}
