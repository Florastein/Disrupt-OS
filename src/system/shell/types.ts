import type { AppId, FsNode, Settings } from '../types'

export interface ShellSession {
  cwd: string
  env: Record<string, string>
  aliases: Record<string, string>
  authenticated: boolean
}

export interface ConfirmOptions {
  title: string
  body?: string
  confirmLabel?: string
  destructive?: boolean
}

export interface PromptOptions {
  title: string
  body?: string
  placeholder?: string
  initialValue?: string
}

export interface ShellHost {
  workspace: number
  confirmDestructive: boolean
  getFs: () => FsNode
  updateFs: (mutate: (root: FsNode) => FsNode) => void
  setCwd: (path: string) => void
  notify: (title: string, body?: string) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
  prompt: (options: PromptOptions) => Promise<string | null>
  openApp: (appId: AppId, props?: Record<string, unknown>) => void
  setSetting: (partial: Partial<Settings>) => void
  closeWindow: () => void
  getHistory: () => string[]
  clearHistory: () => void
}

export interface ExecResult {
  stdout: string
  stderr: string
  code: number
  clear: boolean
  exit: boolean
  cwd: string
}

export interface CommandResult {
  stdout?: string
  stderr?: string
  code?: number
  clear?: boolean
  exit?: boolean
}

export interface CommandContext {
  argv: string[]
  args: string[]
  raw: string
  stdin: string
  session: ShellSession
  host: ShellHost
  getFs: () => FsNode
  updateFs: (mutate: (root: FsNode) => FsNode) => void
  resolve: (path: string) => string
  setCwd: (path: string) => void
  notify: (title: string, body?: string) => void
  confirm: (options: ConfirmOptions) => Promise<boolean>
  prompt: (options: PromptOptions) => Promise<string | null>
  openApp: (appId: AppId, props?: Record<string, unknown>) => void
  run: (line: string) => Promise<ExecResult>
}

export interface Command {
  name: string
  usage: string
  description: string
  group: string
  run: (ctx: CommandContext) => Promise<CommandResult> | CommandResult
}
