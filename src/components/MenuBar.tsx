import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BatteryFull,
  BatteryMedium,
  LayoutGrid,
  Moon,
  Search,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { APPS } from '../system/apps'
import { useOS } from '../system/store'
import { useCollab } from '../system/hooks'
import { useNow } from '../system/hooks'
import { Avatar, formatDateShort, formatTime, handleSpecular, modKey } from '../components/ui'
import { lockSession } from '../system/session'
import { BrandMark } from './BrandMark'

interface MenuItem {
  label?: string
  shortcut?: string
  danger?: boolean
  disabled?: boolean
  separator?: boolean
  action?: () => void
}

interface OpenMenu {
  id: string
  left: number
  top: number
  items: MenuItem[]
}

export function MenuBar() {
  const settings = useOS((s) => s.settings)
  const workspace = useOS((s) => s.workspace)
  const windows = useOS((s) => s.windows)
  const activeId = useOS((s) => s.activeId)
  const setWorkspace = useOS((s) => s.setWorkspace)
  const setOverlay = useOS((s) => s.setOverlay)
  const openApp = useOS((s) => s.openApp)
  const closeWindow = useOS((s) => s.closeWindow)
  const minimizeWindow = useOS((s) => s.minimizeWindow)
  const toggleMaximize = useOS((s) => s.toggleMaximize)
  const updateSettings = useOS((s) => s.updateSettings)
  const confirm = useOS((s) => s.confirm)
  const snap = useCollab()
  const now = useNow(20_000)
  const [menu, setMenu] = useState<OpenMenu | null>(null)

  const activeWindow = windows.find((win) => win.id === activeId) ?? null
  const activeApp = activeWindow ? APPS[activeWindow.appId] : null
  const menuKey = modKey()

  useEffect(() => {
    if (!menu) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [menu])

  const open = (id: string, items: MenuItem[], target: HTMLElement) => {
    if (menu?.id === id) {
      setMenu(null)
      return
    }
    const rect = target.getBoundingClientRect()
    setMenu({
      id,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 250)),
      top: rect.bottom + 5,
      items,
    })
  }

  const close = () => setMenu(null)

  const run = (item: MenuItem) => {
    if (item.disabled || !item.action) return
    close()
    window.setTimeout(() => item.action?.(), 0)
  }

  const systemItems: MenuItem[] = [
    { label: 'About This OS', action: () => openApp('about') },
    { label: 'System Settings…', shortcut: `${menuKey} ,`, action: () => openApp('settings') },
    { separator: true },
    { label: 'Spotlight Search', shortcut: `${menuKey} K`, action: () => setOverlay('spotlight') },
    { label: 'Mission Control', shortcut: 'F3', action: () => setOverlay('missionControl') },
    { label: 'Collaborators', action: () => setOverlay('collaborators') },
    { separator: true },
    {
      label: settings.appearance === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      action: () => updateSettings({ appearance: settings.appearance === 'dark' ? 'light' : 'dark' }),
    },
    { label: 'Disrupt Tour', action: () => openApp('welcome') },
    { separator: true },
    { label: 'Lock Screen', shortcut: `${menuKey} Ctrl Q`, action: lockSession },
    {
      label: 'Restart Desktop…',
      action: async () => {
        const ok = await confirm({
          title: 'Restart the desktop?',
          body: 'Window positions reset. Workspace files, notes, and chat stay intact.',
          confirmLabel: 'Restart',
          destructive: true,
        })
        if (ok) window.location.reload()
      },
    },
  ]

  const appItems: MenuItem[] = activeWindow
    ? [
        { label: 'New Window', shortcut: `${menuKey} N`, action: () => openApp(activeWindow.appId) },
        { label: 'Close Window', shortcut: `${menuKey} W`, action: () => closeWindow(activeWindow.id) },
        { separator: true },
        { label: 'Minimize', shortcut: `${menuKey} M`, action: () => minimizeWindow(activeWindow.id) },
        {
          label: activeWindow.maximized ? 'Restore Window' : 'Zoom Window',
          action: () => toggleMaximize(activeWindow.id),
        },
        { separator: true },
        { label: 'Mission Control', shortcut: 'F3', action: () => setOverlay('missionControl') },
      ]
    : [
        { label: 'No active window', disabled: true },
        { separator: true },
        { label: 'Open Vellum', action: () => openApp('files') },
        { label: 'Open Terminal', action: () => openApp('terminal') },
      ]

  const helpItems: MenuItem[] = [
    { label: 'Disrupt Tour', action: () => openApp('welcome') },
    { label: 'Keyboard Shortcuts', action: () => openApp('settings') },
    { separator: true },
    { label: 'About This OS', action: () => openApp('about') },
    { label: 'About the Sandbox', action: () => openApp('about') },
  ]

  const presence = snap.collaborators.slice(0, 3)
  const Battery = settings.brightness > 60 ? BatteryFull : BatteryMedium

  return (
    <header className="menubar" onPointerMove={handleSpecular}>
      <button
        className={`menubar-logo ${menu?.id === 'system' ? 'is-open' : ''}`}
        onClick={(event) => open('system', systemItems, event.currentTarget)}
        aria-label="Disrupt system menu"
        aria-haspopup="menu"
      >
        <BrandMark size={17} />
      </button>

      <div className="menubar-app">{activeApp?.name ?? 'Disrupt'}</div>

      <button
        className={`menubar-menu ${menu?.id === 'file' ? 'is-open' : ''}`}
        onClick={(event) => open('file', appItems, event.currentTarget)}
        aria-haspopup="menu"
      >
        File
      </button>
      <button
        className={`menubar-menu ${menu?.id === 'window' ? 'is-open' : ''}`}
        onClick={(event) =>
          open(
            'window',
            activeWindow
              ? [
                  { label: 'Minimize', shortcut: `${menuKey} M`, action: () => minimizeWindow(activeWindow.id) },
                  { label: 'Zoom', action: () => toggleMaximize(activeWindow.id) },
                  { separator: true },
                  { label: 'Mission Control', shortcut: 'F3', action: () => setOverlay('missionControl') },
                  {
                    label: 'Bring Window Forward',
                    action: () => useOS.getState().focusWindow(activeWindow.id),
                  },
                ]
              : [{ label: 'No active window', disabled: true }],
            event.currentTarget,
          )
        }
        aria-haspopup="menu"
      >
        Window
      </button>
      <button
        className={`menubar-menu ${menu?.id === 'help' ? 'is-open' : ''}`}
        onClick={(event) => open('help', helpItems, event.currentTarget)}
        aria-haspopup="menu"
      >
        Help
      </button>

      <div className="menubar-center">
        <div className="workspace-pill" role="group" aria-label="Workspaces">
          {Array.from({ length: settings.workspaceCount }, (_, index) => index + 1).map((index) => (
            <button
              key={index}
              className={`ws-dot ${workspace === index ? 'is-active' : ''}`}
              onClick={() => setWorkspace(index)}
              aria-label={`Switch to workspace ${index}`}
              title={`Workspace ${index}`}
            />
          ))}
        </div>
        <button
          className="workspace-pill"
          onClick={() => setOverlay('missionControl')}
          aria-label="Open Mission Control"
          title="Mission Control"
        >
          <LayoutGrid size={11} />
          <span style={{ fontSize: 10, letterSpacing: '0.02em', color: 'var(--text-2)' }}>ws{workspace}</span>
        </button>
      </div>

      <div className="menubar-right">
        <button
          className="menubar-presence"
          onClick={() => setOverlay('collaborators')}
          aria-label="Show collaborators"
          title={`${snap.collaborators.length} connected · ${snap.status}`}
        >
          {presence.map((person) => (
            <Avatar key={person.id} name={person.name} color={person.color} size={17} />
          ))}
          {snap.collaborators.length > 3 ? <span className="presence-count">+{snap.collaborators.length - 3}</span> : null}
          <span className="menubar-dot" style={{ opacity: snap.status === 'connected' || snap.status === 'local' ? 1 : 0.35 }} />
        </button>

        <button className="status-btn" onClick={() => setOverlay('controlCenter')} aria-label="Open Control Center">
          {settings.wifi ? <Wifi size={14} /> : <WifiOff size={14} style={{ opacity: 0.45 }} />}
          {settings.dnd ? <Moon size={13} style={{ opacity: 0.8 }} /> : null}
          <Battery size={16} />
        </button>

        <button className="status-btn" onClick={() => setOverlay('spotlight')} aria-label="Open Spotlight">
          <Search size={14} />
        </button>

        <button
          className="menubar-clock"
          onClick={() => setOverlay('notificationCenter')}
          aria-label="Open notifications"
          title={formatDateShort(now)}
        >
          <span>{formatDateShort(now)}</span>
          <span>{formatTime(now)}</span>
        </button>
      </div>

      {menu
        ? createPortal(
            <>
              <div className="menu-backdrop" onPointerDown={close} onContextMenu={(event) => { event.preventDefault(); close() }} />
              <div
                className="menu-panel"
                role="menu"
                style={{ position: 'fixed', left: menu.left, top: menu.top, zIndex: 1100 }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                {menu.items.map((item, index) =>
                  item.separator ? (
                    <div key={`sep-${index}`} className="menu-sep" />
                  ) : (
                    <button
                      key={`${item.label}-${index}`}
                      className={`menu-item ${item.danger ? 'menu-item--danger' : ''}`}
                      onClick={() => run(item)}
                      disabled={item.disabled}
                      role="menuitem"
                    >
                      <span>{item.label}</span>
                      {item.shortcut ? <span className="menu-shortcut">{item.shortcut}</span> : null}
                    </button>
                  ),
                )}
              </div>
            </>,
            document.body,
          )
        : null}
    </header>
  )
}
