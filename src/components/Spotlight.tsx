import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import {
  Bell,
  Command,
  LayoutGrid,
  Link2,
  Lock,
  Moon,
  Search,
  SlidersHorizontal,
  SquareTerminal,
  SunMoon,
} from 'lucide-react'
import { APPS, LAUNCHABLE_APPS } from '../system/apps'
import { walk } from '../system/fs'
import { useOS } from '../system/store'
import type { AppId, FsNode } from '../system/types'
import { AppTile, handleSpecular, modKey } from '../components/ui'
import { FileGlyph, openNode } from '../apps/shared'
import { copyText } from '../apps/shared'
import { collab } from '../system/collab'
import { lockSession } from '../system/session'

interface Result {
  id: string
  group: string
  title: string
  sub: string
  icon: ReactNode
  hint?: string
  run: () => void
}

const NOUNS = ['settings', 'appearance', 'wallpaper', 'terminal', 'notes', 'files', 'chat', 'collaboration']

export function Spotlight() {
  const root = useOS((s) => s.filesystems[s.workspace])
  const workspace = useOS((s) => s.workspace)
  const settings = useOS((s) => s.settings)
  const openApp = useOS((s) => s.openApp)
  const setOverlay = useOS((s) => s.setOverlay)
  const updateSettings = useOS((s) => s.updateSettings)
  const notify = useOS((s) => s.notify)
  const setWorkspaceCount = useOS((s) => s.setWorkspaceCount)
  const setWorkspace = useOS((s) => s.setWorkspace)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const files = useMemo(() => {
    const list: { path: string; node: FsNode }[] = []
    walk(root, '/', (node, path) => {
      if (path === '/') return
      list.push({ path, node })
    })
    return list
  }, [root])

  const results = useMemo<Result[]>(() => {
    const trimmed = query.trim()
    const needle = trimmed.toLowerCase()
    const tokens = needle.split(/\s+/).filter(Boolean)
    const matches = (haystack: string) => tokens.every((token) => haystack.toLowerCase().includes(token))

    if (trimmed.startsWith('>')) {
      const command = trimmed.slice(1).trim()
      return [
        {
          id: 'run-command',
          group: 'Terminal',
          title: command ? `Run “${command}”` : 'Open Terminal',
          sub: 'New sandboxed shell in this workspace',
          icon: (
            <span className="spotlight-row-icon" style={{ background: 'rgba(255,255,255,.08)' }}>
              <SquareTerminal size={16} />
            </span>
          ),
          run: () => {
            setOverlay(null)
            openApp('terminal', command ? { command } : {})
          },
        },
      ]
    }

    const apps: Result[] = LAUNCHABLE_APPS.map((appId) => {
      const app = APPS[appId]
      return {
        id: `app-${appId}`,
        group: 'Applications',
        title: app.name,
        sub: app.tagline,
        hint: appId === 'notes' || appId === 'chat' ? 'live' : undefined,
        icon: <AppTile appId={appId} size={30} />,
        run: () => {
          setOverlay(null)
          openApp(appId)
        },
      }
    }).filter((item) => {
      const app = APPS[item.id.replace('app-', '') as AppId]
      return !tokens.length || matches(`${app.name} ${app.keywords.join(' ')} ${item.sub}`)
    })

    const searchedFiles: Result[] = tokens.length
      ? files
          .filter(({ path, node }) => matches(`${node.name} ${path}`))
          .slice(0, 7)
          .map(({ path, node }) => ({
            id: `file-${path}`,
            group: 'Files',
            title: node.name,
            sub: path.replace('/home/lumen', '~'),
            icon: (
              <span className="spotlight-row-icon">
                <FileGlyph node={node} size={17} />
              </span>
            ),
            run: () => {
              setOverlay(null)
              openNode(path, node)
            },
          }))
      : []

    const actions: Result[] = [
      {
        id: 'action-lock',
        group: 'Actions',
        title: 'Lock Screen',
        sub: 'Hide the desktop until you unlock',
        icon: actionIcon(Lock),
        run: () => {
          setOverlay(null)
          lockSession()
        },
      },
      {
        id: 'action-mission',
        group: 'Actions',
        title: 'Mission Control',
        sub: 'See every workspace at once',
        icon: actionIcon(LayoutGrid),
        run: () => setOverlay('missionControl'),
      },
      {
        id: 'action-control',
        group: 'Actions',
        title: 'Control Center',
        sub: 'Wi-Fi, focus, brightness, collaboration',
        icon: actionIcon(SlidersHorizontal),
        run: () => setOverlay('controlCenter'),
      },
      {
        id: 'action-notifications',
        group: 'Actions',
        title: 'Notifications',
        sub: 'Recent desktop activity',
        icon: actionIcon(Bell),
        run: () => setOverlay('notificationCenter'),
      },
      {
        id: 'action-theme',
        group: 'Actions',
        title: settings.appearance === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        sub: 'Change the desktop appearance',
        icon: actionIcon(SunMoon),
        run: () => {
          setOverlay(null)
          updateSettings({ appearance: settings.appearance === 'dark' ? 'light' : 'dark' })
        },
      },
      {
        id: 'action-invite',
        group: 'Actions',
        title: 'Copy Invite Link',
        sub: 'Bring someone into this live room',
        icon: actionIcon(Link2),
        run: async () => {
          setOverlay(null)
          const ok = await copyText(collab.shareUrl())
          notify(ok ? 'Invite link copied' : 'Could not copy invite', ok ? 'Share it to collaborate live.' : collab.shareUrl(), 'notes')
        },
      },
      {
        id: 'action-workspace',
        group: 'Actions',
        title: 'New Workspace',
        sub: settings.workspaceCount < 4 ? `Create workspace ${settings.workspaceCount + 1}` : 'Maximum of four workspaces',
        icon: actionIcon(Command),
        run: () => {
          if (settings.workspaceCount >= 4) {
            notify('All workspaces are open', 'Disrupt supports four isolated workspaces.', 'settings')
            return
          }
          setWorkspaceCount(settings.workspaceCount + 1)
          setWorkspace(settings.workspaceCount + 1)
        },
      },
    ].filter((item) => !tokens.length || matches(`${item.title} ${item.sub} ${NOUNS.join(' ')}`))

    return [...apps, ...searchedFiles, ...actions]
  }, [query, files, settings.appearance, settings.workspaceCount, openApp, setOverlay, updateSettings, notify, setWorkspaceCount, setWorkspace])

  useEffect(() => setActive(0), [query])

  const run = (result: Result | undefined) => {
    if (!result) return
    result.run()
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((index) => Math.min(results.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(0, index - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(results[active])
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setOverlay(null)
    }
  }

  return (
    <>
      <div className="spotlight-scrim" onClick={() => setOverlay(null)} />
      <div className="spotlight" role="dialog" aria-label="Spotlight search" onPointerMove={handleSpecular}>
        <div className="spotlight-search">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search apps, files, and commands — or type > for shell"
            aria-label="Search"
            spellCheck={false}
          />
          <kbd className="kbd">esc</kbd>
        </div>

        <div className="spotlight-results">
          {results.length === 0 ? (
            <div className="spotlight-empty">
              No matches in workspace {workspace}. Try an app name, a file, or <code>&gt; neofetch</code>.
            </div>
          ) : (
            results.map((result, index) => {
              const showGroup = index === 0 || results[index - 1].group !== result.group
              return (
                <div key={result.id}>
                  {showGroup ? <div className="spotlight-group">{result.group}</div> : null}
                  <button
                    className={`spotlight-row ${index === active ? 'is-active' : ''}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => run(result)}
                  >
                    {result.icon}
                    <span className="spotlight-row-text">
                      <span className="spotlight-row-title">{result.title}</span>
                      <span className="spotlight-row-sub">{result.sub}</span>
                    </span>
                    {result.hint ? <span className="term-badge">{result.hint}</span> : null}
                    {index === active ? <kbd className="kbd">↩</kbd> : null}
                  </button>
                </div>
              )
            })
          )}
        </div>

        <div className="spotlight-footer">
          <span>
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd> navigate
          </span>
          <span>
            <kbd className="kbd">↩</kbd> open
          </span>
          <span>
            <kbd className="kbd">esc</kbd> close
          </span>
          <span className="spotlight-footer-spacer" />
          <span>
            <kbd className="kbd">{modKey()}</kbd>
            <kbd className="kbd">K</kbd>
          </span>
        </div>
      </div>
    </>
  )
}

function actionIcon(Icon: typeof Lock) {
  return (
    <span className="spotlight-row-icon">
      <Icon size={16} />
    </span>
  )
}

void Moon
