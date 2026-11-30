import { useEffect, useRef, useState } from 'react'
import { FileText, FolderOpen, Sparkles, Trash2 } from 'lucide-react'
import { HOME, TRASH } from '../system/fs'
import { useOS } from '../system/store'
import { useCollab, useNow, useNotesTitle, useSharedNotes, useSystemStats } from '../system/hooks'
import { APP_GRADIENTS, Avatar, formatDateLong, formatTimeShort, truncate } from './ui'

interface DeskItem {
  id: string
  label: string
  icon: typeof FolderOpen
  tile: string
  action: () => void
}

export function DesktopIcons() {
  const openApp = useOS((s) => s.openApp)
  const [selected, setSelected] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const clear = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('.desktop-icon')) return
      setSelected(null)
    }
    window.addEventListener('pointerdown', clear)
    return () => window.removeEventListener('pointerdown', clear)
  }, [])

  const items: DeskItem[] = [
    {
      id: 'home',
      label: 'Home',
      icon: FolderOpen,
      tile: APP_GRADIENTS.folder,
      action: () => openApp('files', { path: HOME }),
    },
    {
      id: 'notes',
      label: 'Shared Notes',
      icon: FileText,
      tile: 'linear-gradient(155deg, #ffe27a, #ffb800 60%, #e08a00)',
      action: () => openApp('notes'),
    },
    {
      id: 'tour',
      label: 'Disrupt Tour',
      icon: Sparkles,
      tile: APP_GRADIENTS.tour,
      action: () => openApp('welcome'),
    },
    {
      id: 'trash',
      label: 'Trash',
      icon: Trash2,
      tile: APP_GRADIENTS.trash,
      action: () => openApp('files', { path: TRASH }),
    },
  ]

  return (
    <div className="desktop-icons" ref={containerRef} aria-label="Desktop shortcuts">
      {items.map((item) => (
        <button
          key={item.id}
          className={`desktop-icon ${selected === item.id ? 'is-selected' : ''}`}
          onClick={() => setSelected(item.id)}
          onDoubleClick={() => {
            setSelected(item.id)
            item.action()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              item.action()
            }
          }}
          aria-label={`Open ${item.label}`}
          title={item.label}
        >
          <span className="di-tile" style={{ background: item.tile }}>
            <item.icon />
          </span>
          <span className="di-label">{item.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Widgets({ workspace }: { workspace: number }) {
  const settings = useOS((s) => s.settings)
  const openApp = useOS((s) => s.openApp)
  const now = useNow(30_000)
  const notes = useNotesTitle(workspace)
  const [preview] = useSharedNotes(workspace)
  const snap = useCollab()
  const stats = useSystemStats(settings.showWidgets)

  if (!settings.showWidgets) return null

  const here = snap.collaborators.filter((person) => person.workspace === workspace)
  const typing = here.filter((person) => person.typing)

  return (
    <div className="widgets">
      <div className="widget widget--clock">
        <div className="widget-clock-time">{formatTimeShort(now)}</div>
        <div className="widget-clock-date">{formatDateLong(now)}</div>
        <div className="widget-clock-weather">
          <span className="dot" style={{ background: 'var(--success)' }} />
          Clear skies · 21° · workspace {workspace}
        </div>
      </div>

      <button className="widget" onClick={() => openApp('notes')} style={{ textAlign: 'left' }}>
        <div className="widget-title">
          <span>Shared note</span>
          <span className="widget-live-title">{notes}</span>
        </div>
        <div className="widget-live-preview">
          {preview.trim() ? truncate(preview.trim().replace(/\s+/g, ' '), 160) : 'An empty canvas for this workspace. Open it and start typing with everyone in the room.'}
        </div>
        <div className="widget-live-foot">
          {here.slice(0, 4).map((person) => (
            <Avatar key={person.id} name={person.name} color={person.color} size={18} />
          ))}
          <span>
            {typing.length > 0
              ? `${typing.map((person) => person.name).join(', ')} editing`
              : `${snap.collaborators.length} connected`}
          </span>
          <span className="status-spacer" />
          <span>ws{workspace}</span>
        </div>
      </button>

      <button className="widget" onClick={() => openApp('about')} style={{ textAlign: 'left' }}>
        <div className="widget-title">
          <span>System</span>
          <span className="widget-live-title">sandboxed</span>
        </div>
        {[
          { label: 'CPU', value: `${Math.round(stats.cpu)}%`, pct: stats.cpu },
          { label: 'Memory', value: `${Math.round(stats.mem)}%`, pct: stats.mem },
          { label: 'Network', value: `${stats.net.toFixed(1)} MB/s`, pct: Math.min(100, stats.net * 5) },
        ].map((row) => (
          <div key={row.label} className="widget-stats-row">
            <span>{row.label}</span>
            <div className="bar">
              <span style={{ width: `${row.pct}%` }} />
            </div>
            <span className="widget-stats-value">{row.value}</span>
          </div>
        ))}
      </button>
    </div>
  )
}
