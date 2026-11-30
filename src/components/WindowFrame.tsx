import { Component, useEffect, useRef, useState } from 'react'
import type { ErrorInfo, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { motion } from 'framer-motion'
import { APPS } from '../system/apps'
import { useOS } from '../system/store'
import { workArea } from '../system/store'
import type { Rect, SnapZone, WindowState } from '../system/types'
import { renderApp } from '../apps'
import { AppTile } from './ui'

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function detectZone(clientX: number, clientY: number): SnapZone | null {
  const width = window.innerWidth
  const height = window.innerHeight
  if (clientY <= 6) return 'top'
  if (clientX <= 8) return clientY > height * 0.62 ? 'bottomleft' : 'left'
  if (clientX >= width - 8) return clientY > height * 0.62 ? 'bottomright' : 'right'
  return null
}

class AppBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App crashed', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="app-crash">
          <div className="app-crash-title">This app hit a snag</div>
          <div className="app-crash-body">{this.state.error.message}</div>
          <button className="btn btn-primary btn-sm" onClick={() => this.setState({ error: null })}>
            Relaunch view
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export function WindowFrame({ win }: { win: WindowState }) {
  const meta = APPS[win.appId]
  const active = useOS((s) => s.activeId === win.id)
  const workspace = useOS((s) => s.workspace)
  const anyDialog = useOS((s) => Boolean(s.dialog))
  const focusWindow = useOS((s) => s.focusWindow)
  const closeWindow = useOS((s) => s.closeWindow)
  const minimizeWindow = useOS((s) => s.minimizeWindow)
  const toggleMaximize = useOS((s) => s.toggleMaximize)
  const setWindowRect = useOS((s) => s.setWindowRect)
  const snapWindow = useOS((s) => s.snapWindow)
  const setSnapPreview = useOS((s) => s.setSnapPreview)

  const [liveRect, setLiveRect] = useState<Rect | null>(null)
  const [animating, setAnimating] = useState(false)
  const [interaction, setInteraction] = useState<'drag' | 'resize' | null>(null)
  const animTimer = useRef<number | null>(null)
  const gestureCleanup = useRef<(() => void) | null>(null)

  useEffect(() => () => {
    gestureCleanup.current?.()
    setSnapPreview(null)
    if (animTimer.current) window.clearTimeout(animTimer.current)
  }, [])

  const rect = liveRect ?? { x: win.x, y: win.y, w: win.w, h: win.h }

  const flashAnimation = () => {
    setAnimating(true)
    if (animTimer.current) window.clearTimeout(animTimer.current)
    animTimer.current = window.setTimeout(() => setAnimating(false), 320)
  }

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('button, input, textarea, select, a')) return
    focusWindow(win.id)
    if (win.maximized) return

    const startX = event.clientX
    const startY = event.clientY
    const origin = { x: win.x, y: win.y }
    const area = workArea()
    setInteraction('drag')
    let last = { ...origin }
    let lastZone: SnapZone | null = null

    const onMove = (moveEvent: PointerEvent) => {
      const x = clamp(origin.x + moveEvent.clientX - startX, -win.w + 140, window.innerWidth - 120)
      const y = clamp(origin.y + moveEvent.clientY - startY, area.y - 8, window.innerHeight - 70)
      last = { x, y }
      setLiveRect({ x, y, w: win.w, h: win.h })
      const zone = detectZone(moveEvent.clientX, moveEvent.clientY)
      if (zone !== lastZone) {
        lastZone = zone
        setSnapPreview(zone)
      }
    }

    const onUp = () => {
      cleanup()
      setInteraction(null)
      setSnapPreview(null)
      setLiveRect(null)
      if (lastZone) {
        flashAnimation()
        snapWindow(win.id, lastZone)
      } else if (last.x !== origin.x || last.y !== origin.y) {
        setWindowRect(win.id, { x: last.x, y: last.y, w: win.w, h: win.h })
      }
    }

    const onCancel = () => {
      cleanup()
      setInteraction(null)
      setSnapPreview(null)
      setLiveRect(null)
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      if (gestureCleanup.current === cleanup) gestureCleanup.current = null
    }

    gestureCleanup.current?.()
    gestureCleanup.current = cleanup
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  const beginResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (win.maximized) return
    focusWindow(win.id)
    const dir = (event.currentTarget as HTMLElement).dataset.dir ?? ''
    setInteraction('resize')
    const startX = event.clientX
    const startY = event.clientY
    const origin = { x: win.x, y: win.y, w: win.w, h: win.h }
    const minW = Math.max(320, meta.minSize[0])
    const minH = Math.max(220, meta.minSize[1])
    let last = { ...origin }

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX
      const dy = moveEvent.clientY - startY
      let { x, y, w, h } = origin
      if (dir.includes('e')) w = Math.max(minW, origin.w + dx)
      if (dir.includes('s')) h = Math.max(minH, origin.h + dy)
      if (dir.includes('w')) {
        w = Math.max(minW, origin.w - dx)
        x = origin.x + (origin.w - w)
      }
      if (dir.includes('n')) {
        h = Math.max(minH, origin.h - dy)
        y = origin.y + (origin.h - h)
      }
      last = { x, y, w, h }
      setLiveRect(last)
    }

    const onUp = () => {
      cleanup()
      setInteraction(null)
      setLiveRect(null)
      setWindowRect(win.id, last)
    }

    const onCancel = () => {
      cleanup()
      setInteraction(null)
      setLiveRect(null)
    }
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      if (gestureCleanup.current === cleanup) gestureCleanup.current = null
    }

    gestureCleanup.current?.()
    gestureCleanup.current = cleanup
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  const onMaximize = () => {
    flashAnimation()
    toggleMaximize(win.id)
  }

  return (
    <motion.div
      className={[
        'window',
        !active ? 'inactive' : '',
        win.minimized ? 'minimized' : '',
        win.maximized ? 'maximized' : '',
        animating ? 'is-animating' : '',
        interaction === 'drag' ? 'dragging' : '',
        interaction === 'resize' ? 'resizing' : '',
        anyDialog ? 'is-behind-dialog' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: win.z }}
      initial={{ opacity: 0, scale: 0.965, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, filter: 'blur(6px)', transition: { duration: 0.16 } }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      onPointerDown={() => {
        if (!active) focusWindow(win.id)
      }}
      role="dialog"
      aria-label={win.title}
    >
      <div className="window-chrome" onPointerDown={beginDrag} onDoubleClick={onMaximize}>
        <div className="traffic">
          <button
            className="traffic-btn traffic-btn--close"
            aria-label="Close window"
            onClick={(event) => {
              event.stopPropagation()
              closeWindow(win.id)
            }}
          />
          <button
            className="traffic-btn traffic-btn--min"
            aria-label="Minimize window"
            onClick={(event) => {
              event.stopPropagation()
              minimizeWindow(win.id)
            }}
          />
          <button
            className="traffic-btn traffic-btn--max"
            aria-label={win.maximized ? 'Restore window' : 'Zoom window'}
            onClick={(event) => {
              event.stopPropagation()
              onMaximize()
            }}
          />
        </div>

        <div className="window-title">
          <AppTile appId={win.appId} size={18} radius={5} className="window-app-tile" />
          <span>{win.title}</span>
        </div>

        <div className="window-meta">
          {win.workspace === workspace && win.props.shared ? <span className="window-badge">shared</span> : null}
          <span className="window-ws">ws{win.workspace}</span>
        </div>
      </div>

      <div className="window-body">
        <AppBoundary>
          {renderApp(win)}
        </AppBoundary>
      </div>

      {!win.maximized && (
        <>
          <div className="rz rz-n" data-dir="n" onPointerDown={beginResize} />
          <div className="rz rz-s" data-dir="s" onPointerDown={beginResize} />
          <div className="rz rz-e" data-dir="e" onPointerDown={beginResize} />
          <div className="rz rz-w" data-dir="w" onPointerDown={beginResize} />
          <div className="rz rz-ne" data-dir="ne" onPointerDown={beginResize} />
          <div className="rz rz-nw" data-dir="nw" onPointerDown={beginResize} />
          <div className="rz rz-se" data-dir="se" onPointerDown={beginResize} />
          <div className="rz rz-sw" data-dir="sw" onPointerDown={beginResize} />
        </>
      )}
    </motion.div>
  )
}
