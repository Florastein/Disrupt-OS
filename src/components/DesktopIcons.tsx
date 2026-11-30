import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { FileText, FolderOpen, GripVertical, Sparkles, Trash2, X } from 'lucide-react'
import { HOME, TRASH } from '../system/fs'
import { useOS } from '../system/store'
import { useCollab, useNow, useNotesTitle, useSharedNotes, useSystemStats } from '../system/hooks'
import { APP_GRADIENTS, Avatar, formatDateLong, formatTimeShort, truncate } from './ui'
import { VellumFolderIcon } from './VellumFolderIcon'

interface DeskItem {
  id: string
  label: string
  icon: typeof FolderOpen
  tile: string
  iconSrc?: boolean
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
      tile: 'transparent',
      iconSrc: true,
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
          <span className={`di-tile ${item.iconSrc ? 'di-tile-vellum' : ''}`} style={{ background: item.tile }}>
            {item.iconSrc ? <VellumFolderIcon size={38} /> : <item.icon />}
          </span>
          <span className="di-label">{item.label}</span>
        </button>
      ))}
    </div>
  )
}

type WidgetId = 'clock' | 'notes' | 'system'

const WIDGET_ORDER: WidgetId[] = ['clock', 'notes', 'system']
const WIDGET_LABELS: Record<WidgetId, string> = { clock: 'Clock', notes: 'Shared note', system: 'System' }
const WIDGET_STORAGE_KEY = 'lumen-widget-layout-v1'
const DEFAULT_WIDGET_WIDTH = 296
const WIDGET_MARGIN = 8
const WIDGET_GAP = 14
const MENUBAR_H = 32

interface WidgetPoint {
  x: number
  y: number
}

interface WidgetLayoutState {
  positions: Partial<Record<WidgetId, WidgetPoint>>
  closed: WidgetId[]
}

function loadWidgetLayout(): WidgetLayoutState {
  try {
    const raw = localStorage.getItem(WIDGET_STORAGE_KEY)
    if (!raw) return { positions: {}, closed: [] }
    const parsed = JSON.parse(raw) as Partial<WidgetLayoutState>
    const positions: Partial<Record<WidgetId, WidgetPoint>> = {}
    for (const id of WIDGET_ORDER) {
      const point = parsed.positions?.[id]
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
        positions[id] = { x: point.x, y: point.y }
      }
    }
    const closed = Array.isArray(parsed.closed)
      ? parsed.closed.filter((id): id is WidgetId => WIDGET_ORDER.includes(id as WidgetId))
      : []
    return { positions, closed }
  } catch {
    return { positions: {}, closed: [] }
  }
}

interface FloatingWidgetProps {
  id: WidgetId
  position: WidgetPoint | null
  contentClassName?: string
  onMove: (id: WidgetId, point: WidgetPoint, announce: boolean) => void
  onClose: (id: WidgetId) => void
  onRegister: (id: WidgetId, node: HTMLDivElement | null) => void
  children: ReactNode
}

function FloatingWidget({ id, position, contentClassName, onMove, onClose, onRegister, children }: FloatingWidgetProps) {
  const [dragging, setDragging] = useState(false)
  const offsetRef = useRef({ x: 0, y: 0 })
  const lastRef = useRef<WidgetPoint | null>(null)
  const label = WIDGET_LABELS[id]

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    const widget = event.currentTarget.closest('.widget') as HTMLElement | null
    if (!widget) return
    const rect = widget.getBoundingClientRect()
    offsetRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    lastRef.current = null
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const point = { x: event.clientX - offsetRef.current.x, y: event.clientY - offsetRef.current.y }
    lastRef.current = point
    onMove(id, point, false)
  }

  const endDrag = () => {
    setDragging(false)
    if (lastRef.current) {
      onMove(id, lastRef.current, true)
      lastRef.current = null
    }
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 32 : 12
    let dx = 0
    let dy = 0
    if (event.key === 'ArrowLeft') dx = -step
    else if (event.key === 'ArrowRight') dx = step
    else if (event.key === 'ArrowUp') dy = -step
    else if (event.key === 'ArrowDown') dy = step
    else return
    event.preventDefault()
    const widget = event.currentTarget.closest('.widget') as HTMLElement | null
    if (!widget) return
    const rect = widget.getBoundingClientRect()
    onMove(id, { x: rect.left + dx, y: rect.top + dy }, true)
  }

  return (
    <div
      className={`widget ${dragging ? 'is-dragging' : ''}`}
      ref={(node) => onRegister(id, node)}
      style={{
        left: position ? `${position.x}px` : 0,
        top: position ? `${position.y}px` : 0,
        visibility: position ? 'visible' : 'hidden',
      }}
    >
      <div className="widget-chrome">
        <button
          type="button"
          className="widget-handle"
          aria-label={`Move ${label} widget. Use arrow keys to move.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
        >
          <GripVertical size={14} aria-hidden="true" />
        </button>
        <button type="button" className="widget-close" aria-label={`Close ${label} widget`} onClick={() => onClose(id)}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div className={`widget-contents ${contentClassName ?? ''}`}>{children}</div>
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

  const containerRef = useRef<HTMLDivElement>(null)
  const nodeRefs = useRef<Partial<Record<WidgetId, HTMLDivElement | null>>>({})
  const [layout, setLayout] = useState<WidgetLayoutState>(loadWidgetLayout)
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(layout))
      } catch {
        /* storage unavailable */
      }
    }, 180)
    return () => window.clearTimeout(timer)
  }, [layout])

  const prevShowWidgets = useRef(settings.showWidgets)
  useEffect(() => {
    if (settings.showWidgets && !prevShowWidgets.current) {
      setLayout((prev) => ({ ...prev, closed: [] }))
    }
    prevShowWidgets.current = settings.showWidgets
  }, [settings.showWidgets])

  useLayoutEffect(() => {
    if (!settings.showWidgets) return
    const container = containerRef.current
    if (!container) return
    const width = container.clientWidth
    setLayout((prev) => {
      if (WIDGET_ORDER.every((id) => prev.positions[id])) return prev
      const positions = { ...prev.positions }
      let y = MENUBAR_H + 16
      for (const id of WIDGET_ORDER) {
        const element = nodeRefs.current[id]
        const height = element?.offsetHeight ?? 0
        if (!positions[id]) {
          const elementWidth = element?.offsetWidth ?? DEFAULT_WIDGET_WIDTH
          positions[id] = { x: Math.max(WIDGET_MARGIN, width - elementWidth - 16), y }
        }
        y += (height || 150) + WIDGET_GAP
      }
      return { ...prev, positions }
    })
  }, [settings.showWidgets, layout.closed])

  const clampPosition = useCallback((id: WidgetId, point: WidgetPoint): WidgetPoint => {
    const container = containerRef.current
    const element = nodeRefs.current[id]
    const width = container?.clientWidth ?? window.innerWidth
    const height = container?.clientHeight ?? window.innerHeight
    const nodeWidth = element?.offsetWidth ?? DEFAULT_WIDGET_WIDTH
    const nodeHeight = element?.offsetHeight ?? 0
    const maxX = Math.max(WIDGET_MARGIN, width - nodeWidth - WIDGET_MARGIN)
    const maxY = Math.max(MENUBAR_H + WIDGET_MARGIN, height - nodeHeight - WIDGET_MARGIN)
    return {
      x: Math.min(Math.max(WIDGET_MARGIN, point.x), maxX),
      y: Math.min(Math.max(MENUBAR_H + WIDGET_MARGIN, point.y), maxY),
    }
  }, [])

  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => {
        let changed = false
        const positions = { ...prev.positions }
        for (const id of WIDGET_ORDER) {
          const current = positions[id]
          if (!current) continue
          const next = clampPosition(id, current)
          if (next.x !== current.x || next.y !== current.y) {
            positions[id] = next
            changed = true
          }
        }
        return changed ? { ...prev, positions } : prev
      })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [clampPosition])

  const moveWidget = useCallback(
    (id: WidgetId, point: WidgetPoint, announce: boolean) => {
      const origin = containerRef.current?.getBoundingClientRect()
      const local = { x: point.x - (origin?.left ?? 0), y: point.y - (origin?.top ?? 0) }
      const next = clampPosition(id, local)
      setLayout((prev) => ({ ...prev, positions: { ...prev.positions, [id]: next } }))
      if (announce) setAnnouncement(`${WIDGET_LABELS[id]} widget moved`)
    },
    [clampPosition],
  )

  const closeWidget = useCallback((id: WidgetId) => {
    setLayout((prev) => (prev.closed.includes(id) ? prev : { ...prev, closed: [...prev.closed, id] }))
  }, [])

  const registerNode = useCallback((id: WidgetId, node: HTMLDivElement | null) => {
    nodeRefs.current[id] = node
  }, [])

  if (!settings.showWidgets) return null

  const here = snap.collaborators.filter((person) => person.workspace === workspace)
  const typing = here.filter((person) => person.typing)
  const isClosed = (id: WidgetId) => layout.closed.includes(id)

  return (
    <div className="widgets" ref={containerRef}>
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {!isClosed('clock') ? (
        <FloatingWidget
          id="clock"
          position={layout.positions.clock ?? null}
          contentClassName="widget--clock"
          onMove={moveWidget}
          onClose={closeWidget}
          onRegister={registerNode}
        >
          <div className="widget-clock-time">{formatTimeShort(now)}</div>
          <div className="widget-clock-date">{formatDateLong(now)}</div>
          <div className="widget-clock-weather">
            <span className="dot" style={{ background: 'var(--success)' }} />
            Clear skies · 21° · workspace {workspace}
          </div>
        </FloatingWidget>
      ) : null}

      {!isClosed('notes') ? (
        <FloatingWidget
          id="notes"
          position={layout.positions.notes ?? null}
          onMove={moveWidget}
          onClose={closeWidget}
          onRegister={registerNode}
        >
          <button className="widget-body" onClick={() => openApp('notes')}>
            <div className="widget-title">
              <span>Shared note</span>
              <span className="widget-live-title">{notes}</span>
            </div>
            <div className="widget-live-preview">
              {preview.trim()
                ? truncate(preview.trim().replace(/\s+/g, ' '), 160)
                : 'An empty canvas for this workspace. Open it and start typing with everyone in the room.'}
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
        </FloatingWidget>
      ) : null}

      {!isClosed('system') ? (
        <FloatingWidget
          id="system"
          position={layout.positions.system ?? null}
          onMove={moveWidget}
          onClose={closeWidget}
          onRegister={registerNode}
        >
          <button className="widget-body" onClick={() => openApp('about')}>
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
        </FloatingWidget>
      ) : null}
    </div>
  )
}
