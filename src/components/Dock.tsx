import { useEffect, useRef } from 'react'
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { APPS, DOCK_APPS } from '../system/apps'
import { TRASH } from '../system/fs'
import { useOS } from '../system/store'
import type { AppId } from '../system/types'
import { handleSpecular } from './ui'

export function Dock() {
  const windows = useOS((s) => s.windows)
  const workspace = useOS((s) => s.workspace)
  const activeId = useOS((s) => s.activeId)
  const openApp = useOS((s) => s.openApp)
  const focusWindow = useOS((s) => s.focusWindow)
  const magnify = useOS((s) => s.settings.dockMagnify)
  const reduceMotion = useOS((s) => s.settings.reduceMotion)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  const activeWindow = windows.find((win) => win.id === activeId)

  const resetTransforms = () => {
    for (const item of itemRefs.current) {
      if (item) item.style.transform = ''
    }
  }

  useEffect(() => {
    if (!magnify || reduceMotion) resetTransforms()
  }, [magnify, reduceMotion])


  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!magnify || reduceMotion) return
    for (const item of itemRefs.current) {
      if (!item) continue
      const rect = item.getBoundingClientRect()
      const center = rect.left + rect.width / 2
      const distance = Math.abs(event.clientX - center)
      const influence = Math.max(0, 1 - distance / 150)
      item.style.transform = `scale(${(1 + influence * 0.52).toFixed(3)}) translateY(${(-influence * 11).toFixed(2)}px)`
    }
  }

  const launch = (appId: AppId, event: ReactMouseEvent<HTMLButtonElement>) => {
    const candidates = windows
      .filter((win) => win.appId === appId && win.workspace === workspace)
      .sort((a, b) => b.z - a.z)
    const target = candidates[0]
    if (target) {
      focusWindow(target.id)
    } else {
      openApp(appId)
      const button = event.currentTarget
      button.classList.add('launching')
      window.setTimeout(() => button.classList.remove('launching'), 920)
    }
  }

  return (
    <div
      className="dock-wrap"
      onPointerMove={(event) => {
        handleSpecular(event)
        onMove(event)
      }}
      onPointerLeave={resetTransforms}
      role="toolbar"
      aria-label="Dock"
    >
      <div className="dock">
        {DOCK_APPS.map((appId, index) => {
          const app = APPS[appId]
          const Icon = app.icon
          const running = windows.some((win) => win.appId === appId && win.workspace === workspace)
          const isActive = activeWindow?.appId === appId
          return (
            <button
              key={appId}
              ref={(element) => {
                itemRefs.current[index] = element
              }}
              className={`dock-item ${isActive ? 'is-active' : ''}`}
              onClick={(event) => launch(appId, event)}
              aria-label={`Open ${app.name}`}
            >
              <div className={`dock-icon ${app.iconSrc ? 'dock-icon-image-only' : ''}`} style={{ background: app.iconSrc ? 'transparent' : app.tile }}>
                {app.iconSrc ? <img className="dock-icon-image" src={app.iconSrc} alt="" /> : <Icon />}
              </div>
              {running ? <span className="running-dot" /> : null}
              <span className="dock-tip">{app.name}</span>
            </button>
          )
        })}

        <div className="dock-sep" />

        <button
          className="dock-item dock-trash"
          onClick={() => openApp('files', { path: TRASH })}
          aria-label="Open Trash"
        >
          <div className="dock-icon">
            <Trash2 />
          </div>
          <span className="dock-tip">Trash</span>
        </button>
      </div>
    </div>
  )
}
