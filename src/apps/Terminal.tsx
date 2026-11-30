import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { Lock, Plus, SquareTerminal, X } from 'lucide-react'
import { HOME, basename, getNode, resolvePath } from '../system/fs'
import { useOS } from '../system/store'
import { allCommands, runShell } from '../system/shell'
import type { ShellHost, ShellSession } from '../system/shell'
import { useWindowTitle } from './shared'
import type { AppId, Settings } from '../system/types'

interface OutEntry {
  id: string
  kind: 'banner' | 'command' | 'output' | 'error' | 'notice'
  text?: string
  command?: string
  cwd?: string
}

interface TermTab {
  id: string
  title: string
  cwd: string
  input: string
  history: string[]
  histIndex: number
  busy: boolean
  entries: OutEntry[]
}

let seq = 0
const nextId = (prefix: string) => `${prefix}-${++seq}-${Date.now().toString(36)}`
const MAX_ENTRIES = 400

const BASE_COLORS = [
  '#15171c',
  '#ff6b6b',
  '#69db7c',
  '#ffd43b',
  '#74c0fc',
  '#da77f2',
  '#66d9e8',
  '#e9ecef',
  '#495057',
  '#ff8787',
  '#8ce99a',
  '#ffe066',
  '#a5d8ff',
  '#e599f7',
  '#99e9f2',
  '#f8f9fa',
]

function color256(index: number): string {
  if (index < 16) return BASE_COLORS[index] ?? BASE_COLORS[15]
  if (index < 232) {
    const n = index - 16
    const levels = [0, 95, 135, 175, 215, 255]
    const r = levels[Math.floor(n / 36) % 6]
    const g = levels[Math.floor(n / 6) % 6]
    const b = levels[n % 6]
    return `rgb(${r}, ${g}, ${b})`
  }
  const level = 8 + (index - 232) * 10
  return `rgb(${level}, ${level}, ${level})`
}

interface AnsiState {
  fg?: string
  bg?: string
  bold?: boolean
  dim?: boolean
  italic?: boolean
  underline?: boolean
  inverse?: boolean
}

function applySgr(state: AnsiState, codes: number[]): AnsiState {
  const next = { ...state }
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]
    if (code === 0) return {}
    if (code === 1) next.bold = true
    else if (code === 2) next.dim = true
    else if (code === 3) next.italic = true
    else if (code === 4) next.underline = true
    else if (code === 7) next.inverse = true
    else if (code === 22) {
      next.bold = false
      next.dim = false
    } else if (code === 23) next.italic = false
    else if (code === 24) next.underline = false
    else if (code === 27) next.inverse = false
    else if (code >= 30 && code <= 37) next.fg = BASE_COLORS[code - 30]
    else if (code >= 90 && code <= 97) next.fg = BASE_COLORS[code - 90 + 8]
    else if (code >= 40 && code <= 47) next.bg = BASE_COLORS[code - 40]
    else if (code >= 100 && code <= 107) next.bg = BASE_COLORS[code - 100 + 8]
    else if (code === 39) next.fg = undefined
    else if (code === 49) next.bg = undefined
    else if (code === 38 || code === 48) {
      const isFg = code === 38
      if (codes[i + 1] === 5) {
        const value = color256(codes[i + 2] ?? 0)
        if (isFg) next.fg = value
        else next.bg = value
        i += 2
      } else if (codes[i + 1] === 2) {
        const value = `rgb(${codes[i + 2] ?? 0}, ${codes[i + 3] ?? 0}, ${codes[i + 4] ?? 0})`
        if (isFg) next.fg = value
        else next.bg = value
        i += 4
      }
    }
  }
  return next
}

function AnsiText({ text }: { text: string }) {
  const runs = useMemo(() => {
    const out: { text: string; style: AnsiState; key: number }[] = []
    let state: AnsiState = {}
    let buffer = ''
    let key = 0
    const flush = () => {
      if (!buffer) return
      out.push({ text: buffer, style: state, key: key++ })
      buffer = ''
    }
    const regex = /\u001b\[([0-9;]*)m/g
    let last = 0
    let match: RegExpExecArray | null
    while ((match = regex.exec(text))) {
      buffer += text.slice(last, match.index)
      flush()
      state = applySgr(state, match[1].split(';').filter(Boolean).map((value) => Number(value)))
      last = match.index + match[0].length
    }
    buffer += text.slice(last)
    flush()
    return out
  }, [text])

  return (
    <>
      {runs.map((run) => {
        const style = run.style
        return (
          <span
            key={run.key}
            className={[
              style.bold ? 'ansi-bold' : '',
              style.dim ? 'ansi-dim' : '',
              style.italic ? 'ansi-italic' : '',
              style.underline ? 'ansi-underline' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{
              color: style.inverse ? style.bg ?? '#0b0e14' : style.fg,
              background: style.inverse ? style.fg ?? '#e9ecef' : style.bg,
            }}
          >
            {run.text}
          </span>
        )
      })}
    </>
  )
}

function prettyPath(path: string): string {
  if (path === HOME) return '~'
  if (path.startsWith(`${HOME}/`)) return `~${path.slice(HOME.length)}`
  return path
}

function shortPath(path: string): string {
  const pretty = prettyPath(path)
  if (pretty.length <= 34) return pretty
  return `…${pretty.slice(-33)}`
}

function makeTab(cwd: string, workspace: number): TermTab {
  return {
    id: nextId('tab'),
    title: basename(cwd) || '~',
    cwd,
    input: '',
    history: [],
    histIndex: -1,
    busy: false,
    entries: [
      {
        id: nextId('e'),
        kind: 'banner',
        text: `workspace ${workspace}`,
      },
    ],
  }
}

function makeSession(workspace: number, cwd: string, userName: string): ShellSession {
  return {
    cwd,
    env: {
      USER: userName,
      LOGNAME: userName,
      HOSTNAME: 'disrupt',
      HOME,
      SHELL: '/bin/lumen',
      TERM: 'xterm-256color',
      PATH: '/usr/local/bin:/usr/bin:/bin',
      PWD: cwd,
      WORKSPACE: String(workspace),
      LANG: 'en_US.UTF-8',
    },
    aliases: {
      ll: 'ls -l',
      la: 'ls -la',
      '..': 'cd ..',
      gs: 'git status',
    },
    authenticated: false,
  }
}

export function TerminalApp({
  windowId,
  workspace,
  initialCommand,
}: {
  windowId: string
  workspace: number
  initialCommand?: string
}) {
  const storedCwd = useOS((s) => s.cwd[workspace])
  const accountName = useOS((s) => s.settings.displayName.trim() || 'Guest')
  const closeWindow = useOS((s) => s.closeWindow)
  const notify = useOS((s) => s.notify)
  const setCwd = useOS((s) => s.setCwd)
  const updateFs = useOS((s) => s.updateFs)
  const confirm = useOS((s) => s.confirm)
  const prompt = useOS((s) => s.prompt)
  const updateSettings = useOS((s) => s.updateSettings)

  const [tabs, setTabs] = useState<TermTab[]>(() => [makeTab(storedCwd || HOME, workspace)])
  const [activeId, setActiveId] = useState(() => tabs[0].id)
  const [hint, setHint] = useState<string | null>(null)
  const tabsRef = useRef(tabs)
  tabsRef.current = tabs
  const sessions = useRef(new Map<string, ShellSession>())
  const inputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bootedRef = useRef(false)

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0]
  useWindowTitle(windowId, activeTab ? `Terminal — ${shortPath(activeTab.cwd)}` : 'Terminal')


  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    node.scrollTo({ top: node.scrollHeight })
  }, [activeTab?.entries.length, activeId, activeTab?.busy])

  useEffect(() => {
    inputRef.current?.focus()
    setHint(null)
  }, [activeId])

  const ensureSession = (tab: TermTab): ShellSession => {
    let session = sessions.current.get(tab.id)
    if (!session) {
      session = makeSession(workspace, tab.cwd, accountName)
      sessions.current.set(tab.id, session)
    }
    session.env.USER = accountName
    session.env.LOGNAME = accountName
    session.env.HOSTNAME = 'disrupt'
    session.cwd = tab.cwd
    return session
  }

  const shellHost = (session: ShellSession): ShellHost => ({
    workspace,
    confirmDestructive: useOS.getState().settings.confirmDestructive,
    getFs: () => useOS.getState().filesystems[workspace],
    updateFs: (mutate) => updateFs(workspace, mutate),
    setCwd: (path) => {
      session.cwd = path
      setCwd(workspace, path)
    },
    notify,
    confirm,
    prompt,
    openApp: (appId: AppId, props?: Record<string, unknown>) => useOS.getState().openApp(appId, props),
    setSetting: (partial: Partial<Settings>) => updateSettings(partial),
    closeWindow: () => closeWindow(windowId),
    getHistory: () => tabsRef.current.find((tab) => tab.id === activeId)?.history ?? [],
    clearHistory: () =>
      setTabs((prev) => prev.map((tab) => (tab.id === activeId ? { ...tab, history: [], histIndex: -1 } : tab))),
  })

  const execute = async (tabId: string, raw: string) => {
    const command = raw.trim()
    if (!command) return
    const tab = tabsRef.current.find((item) => item.id === tabId)
    if (!tab || tab.busy) return
    const session = ensureSession(tab)
    const entry: OutEntry = { id: nextId('e'), kind: 'command', command, cwd: session.cwd }
    const history = tab.history[tab.history.length - 1] === command ? tab.history : [...tab.history, command].slice(-100)
    setTabs((prev) =>
      prev.map((item) =>
        item.id === tabId
          ? { ...item, input: '', busy: true, history, histIndex: -1, entries: [...item.entries, entry].slice(-MAX_ENTRIES) }
          : item,
      ),
    )

    const result = await runShell(command, session, shellHost(session))

    if (result.exit) {
      setTabs((prev) => prev.filter((item) => item.id !== tabId))
      sessions.current.delete(tabId)
      const remaining = tabsRef.current.filter((item) => item.id !== tabId)
      if (remaining.length === 0) closeWindow(windowId)
      else if (tabId === activeId) setActiveId(remaining[0].id)
      return
    }

    setTabs((prev) =>
      prev.map((item) => {
        if (item.id !== tabId) return item
        let entries = result.clear ? [] : item.entries
        if (result.stdout) entries = [...entries, { id: nextId('e'), kind: 'output', text: result.stdout }]
        if (result.stderr) entries = [...entries, { id: nextId('e'), kind: 'error', text: result.stderr }]
        return {
          ...item,
          busy: false,
          cwd: session.cwd,
          title: basename(session.cwd) || '~',
          entries: entries.slice(-MAX_ENTRIES),
        }
      }),
    )
  }

  useEffect(() => {
    if (bootedRef.current) return
    bootedRef.current = true
    if (initialCommand) {
      const id = activeId
      window.setTimeout(() => void execute(id, initialCommand), 350)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCommand])

  const addTab = () => {
    const cwd = activeTab?.cwd || storedCwd || HOME
    const tab = makeTab(cwd, workspace)
    setTabs((prev) => [...prev, tab])
    setActiveId(tab.id)
    setHint(null)
    window.setTimeout(() => inputRef.current?.focus(), 30)
  }

  const closeTab = (id: string) => {
    setHint(null)
    sessions.current.delete(id)
    if (tabs.length <= 1) {
      closeWindow(windowId)
      return
    }
    const index = tabs.findIndex((tab) => tab.id === id)
    const remaining = tabs.filter((tab) => tab.id !== id)
    setTabs(remaining)
    if (id === activeId) setActiveId(remaining[Math.max(0, index - 1)]?.id ?? remaining[0].id)
  }

  const setInput = (value: string) => {
    setHint(null)
    setTabs((prev) => prev.map((tab) => (tab.id === activeId ? { ...tab, input: value } : tab)))
  }

  const complete = () => {
    if (!activeTab) return
    const value = activeTab.input
    const caret = inputRef.current?.selectionStart ?? value.length
    const before = value.slice(0, caret)
    const tokens = before.split(/\s+/)
    const last = tokens[tokens.length - 1] ?? ''
    const atCommand = tokens.length === 1 && !/\s$/.test(before)
    let options: string[] = []
    let base = ''

    if (atCommand) {
      options = allCommands()
        .map((command) => command.name)
        .filter((name) => name.startsWith(last))
        .sort()
      base = last
    } else {
      const root = useOS.getState().filesystems[workspace]
      const dirPart = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : ''
      const filePart = last.slice(dirPart.length)
      const dirPath = resolvePath(activeTab.cwd, dirPart || '.')
      const dir = getNode(root, dirPath)
      if (!dir || dir.type !== 'dir') return
      options = Object.keys(dir.children ?? {})
        .filter((name) => (filePart.startsWith('.') ? true : !name.startsWith('.')) && name.startsWith(filePart))
        .sort()
        .map((name) => {
          const child = dir.children?.[name]
          return `${dirPart}${name}${child?.type === 'dir' ? '/' : ''}`
        })
      base = last
    }

    if (options.length === 0) return
    if (options.length === 1) {
      const completion = options[0]
      setInput(`${before.slice(0, before.length - base.length)}${completion}${value.slice(caret)}`)
      return
    }

    let prefix = options[0]
    for (const option of options) {
      while (!option.startsWith(prefix) && prefix) prefix = prefix.slice(0, -1)
    }
    if (prefix.length > base.length) {
      setInput(`${before.slice(0, before.length - base.length)}${prefix}${value.slice(caret)}`)
    }
    setHint(options.slice(0, 14).join('   '))
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!activeTab) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void execute(activeTab.id, activeTab.input)
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      complete()
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!activeTab.history.length) return
      const next = activeTab.histIndex < 0 ? activeTab.history.length - 1 : Math.max(0, activeTab.histIndex - 1)
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeId ? { ...tab, histIndex: next, input: tab.history[next] ?? '' } : tab,
        ),
      )
      setHint(null)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (activeTab.histIndex < 0) return
      const next = activeTab.histIndex + 1
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === activeId
            ? {
                ...tab,
                histIndex: next >= tab.history.length ? -1 : next,
                input: next >= tab.history.length ? '' : tab.history[next] ?? '',
              }
            : tab,
        ),
      )
      return
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault()
      setTabs((prev) => prev.map((tab) => (tab.id === activeId ? { ...tab, entries: [] } : tab)))
      return
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'c') {
      event.preventDefault()
      if (!activeTab.input) {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === activeId
              ? { ...tab, entries: [...tab.entries, { id: nextId('e'), kind: 'notice' as const, text: '^C' }].slice(-MAX_ENTRIES) }
              : tab,
          ),
        )
      }
      setInput('')
      return
    }
    if (event.ctrlKey && event.key.toLowerCase() === 'd') {
      if (!activeTab.input) {
        event.preventDefault()
        closeTab(activeId)
      }
    }
  }

  const promptUser = accountName
  const promptHost = 'disrupt'

  return (
    <div className="term">
      <div className="term-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`term-tab ${tab.id === activeId ? 'is-active' : ''}`}
            onClick={() => setActiveId(tab.id)}
            title={prettyPath(tab.cwd)}
          >
            <SquareTerminal size={11} />
            <span>{tab.title || '~'}</span>
            <span
              className="term-tab-close"
              role="button"
              aria-label="Close tab"
              onClick={(event) => {
                event.stopPropagation()
                closeTab(tab.id)
              }}
            >
              <X size={10} />
            </span>
          </button>
        ))}
        <button className="term-tab-add" onClick={addTab} aria-label="New tab">
          <Plus size={12} />
        </button>
        <div className="term-tabs-spacer" />
      </div>

      <div
        className="term-screen"
        ref={scrollRef}
        onClick={() => {
          const selection = window.getSelection()
          if (!selection || selection.isCollapsed) inputRef.current?.focus()
        }}
        style={{ fontSize: 'var(--terminal-font-size, 12.5px)' }}
      >
        {activeTab?.entries.map((entry) => {
          if (entry.kind === 'banner') {
            return (
              <div key={entry.id} className="term-entry term-entry--banner">
                <div className="term-banner-title">
                  DISRUPT SHELL <span>1.0</span> · liquid workspace {entry.text}
                </div>
                <div className="term-banner-sub">
                  Sandboxed session. No host access. Type <strong>help</strong> for commands, <strong>neofetch</strong> for details.
                </div>
              </div>
            )
          }
          if (entry.kind === 'command') {
            return (
              <div key={entry.id} className="term-entry">
                <span className="term-prompt">
                  <span className="u">{promptUser}</span>
                  <span className="at">@</span>
                  <span className="h">{promptHost}</span>
                  <span className="sep">:</span>
                  <span className="p">{prettyPath(entry.cwd ?? HOME)}</span>
                  <span className="sig">$</span>
                </span>{' '}
                {entry.command}
              </div>
            )
          }
          if (entry.kind === 'notice') {
            return (
              <div key={entry.id} className="term-entry term-entry--notice">
                {entry.text}
              </div>
            )
          }
          return (
            <pre key={entry.id} className={`term-entry ${entry.kind === 'error' ? 'term-entry--err' : ''}`}>
              <AnsiText text={entry.text ?? ''} />
            </pre>
          )
        })}

        <div className="term-input-line">
          <span className="term-prompt">
            <span className="u">{promptUser}</span>
            <span className="at">@</span>
            <span className="h">{promptHost}</span>
            <span className="sep">:</span>
            <span className="p">{prettyPath(activeTab?.cwd ?? HOME)}</span>
            <span className={activeTab?.busy ? 'sig busy' : 'sig'}>$</span>
          </span>
          <input
            ref={inputRef}
            className="term-input"
            value={activeTab?.input ?? ''}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="Terminal command"
            disabled={!activeTab || activeTab.busy}
          />
        </div>
        {hint ? <div className="term-hint">{hint}</div> : null}
        {activeTab?.busy ? <div className="term-running">running…</div> : null}
      </div>

      <div className="term-status">
        <span className="term-badge term-badge--safe">
          <span className="dot" />
          sandboxed
        </span>
        <span>ws{workspace}</span>
        <span>·</span>
        <span>{shortPath(activeTab?.cwd ?? HOME)}</span>
        <span className="spacer" />
        <span>UTF-8</span>
        <span>·</span>
        <span>bash 5.2</span>
        <span>·</span>
        <span>
          <Lock size={10} style={{ verticalAlign: -1 }} /> no host access
        </span>
      </div>
    </div>
  )
}
