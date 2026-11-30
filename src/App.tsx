import { useEffect } from 'react'
import type { CSSProperties } from 'react'
import { useOS } from './system/store'
import { collab } from './system/collab'
import { lockSession } from './system/session'
import { Desktop } from './components/Desktop'
import { BootScreen } from './components/BootScreen'
import { LockScreen } from './components/LockScreen'
import { Spotlight } from './components/Spotlight'
import { ControlCenter } from './components/ControlCenter'
import { NotificationCenter } from './components/NotificationCenter'
import { MissionControl } from './components/MissionControl'
import { CollaboratorsPanel } from './components/CollaboratorsPanel'
import { Toasts } from './components/Toasts'
import { Dialog } from './components/Dialog'
import { AccountSetup } from './components/AccountSetup'

export default function App() {
  const booted = useOS((s) => s.booted)
  const locked = useOS((s) => s.locked)
  const accountSetupComplete = useOS((s) => s.accountSetupComplete)
  const toured = useOS((s) => s.toured)
  const overlay = useOS((s) => s.overlay)
  const settings = useOS((s) => s.settings)
  const workspace = useOS((s) => s.workspace)
  const activeId = useOS((s) => s.activeId)
  const windows = useOS((s) => s.windows)

  const activeApp = windows.find((win) => win.id === activeId)?.appId ?? 'desktop'

  const glassAlpha = Math.min(0.88, 0.24 + settings.glassIntensity * 0.0042)
  const glassBlur = Math.min(64, 16 + settings.glassIntensity * 0.4)

  const rootStyle = {
    '--glass-alpha': glassAlpha.toFixed(2),
    '--glass-blur': `${glassBlur.toFixed(1)}px`,
    '--screen-brightness': `${settings.brightness}%`,
    '--dock-size': `${settings.dockSize}px`,
    '--terminal-font-size': `${settings.terminalFontSize}px`,
  } as CSSProperties

  useEffect(() => {
    const state = useOS.getState()
    collab.start({
      name: state.settings.displayName,
      color: state.settings.userColor,
      workspace: state.workspace,
      app: 'desktop',
    })
  }, [])

  useEffect(() => {
    collab.updatePresence({
      name: settings.displayName,
      color: settings.userColor,
      workspace,
      app: activeApp,
      typing: false,
    })
  }, [settings.displayName, settings.userColor, workspace, activeApp])

  useEffect(() => {
    const known = new Set(collab.others().map((person) => person.id))
    return collab.subscribe(() => {
      for (const person of collab.others()) {
        if (known.has(person.id)) continue
        known.add(person.id)
        useOS
          .getState()
          .notify(`${person.name} joined the room`, `They’re in Workspace ${person.workspace}. Shared notes and chat are live.`, 'notes')
      }
    })
  }, [])

  useEffect(() => {
    if (!booted) return
    const state = useOS.getState()
    state.ensureWorkspaces()
    if (state.accountSetupComplete && sessionStorage.getItem('lumen-session') === '1') state.unlock()
  }, [booted, accountSetupComplete])

  useEffect(() => {
    if (!booted || locked || !accountSetupComplete || toured) return
    const state = useOS.getState()
    state.setToured()
    state.openApp('welcome')
  }, [booted, locked, accountSetupComplete, toured])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const state = useOS.getState()
      if (!state.booted || !state.accountSetupComplete || state.locked) return
      const mod = event.metaKey || event.ctrlKey

      if (event.key === 'Escape') {
        if (state.dialog || state.overlay) {
          event.preventDefault()
          if (!state.dialog) state.setOverlay(null)
        }
        return
      }

      if (mod && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        state.toggleOverlay('spotlight')
        return
      }

      if (mod && !event.altKey && event.key === '`') {
        event.preventDefault()
        state.setOverlay(null)
        state.openApp('terminal')
        return
      }

      if (mod && !event.altKey && event.key === ',') {
        event.preventDefault()
        state.setOverlay(null)
        state.openApp('settings')
        return
      }

      if (mod && event.altKey && event.key.toLowerCase() === 'q') {
        event.preventDefault()
        lockSession()
        return
      }

      if (event.key === 'F3' || (event.ctrlKey && !event.altKey && !event.metaKey && event.key === 'ArrowUp')) {
        event.preventDefault()
        state.toggleOverlay('missionControl')
        return
      }

      if (event.ctrlKey && !event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault()
        state.cycleWorkspace(-1)
        return
      }

      if (event.ctrlKey && !event.altKey && event.key === 'ArrowRight') {
        event.preventDefault()
        state.cycleWorkspace(1)
        return
      }

      if (event.ctrlKey && !event.metaKey && !event.altKey && /^[1-4]$/.test(event.key)) {
        event.preventDefault()
        state.setWorkspace(Number(event.key))
        return
      }

      if (event.ctrlKey && event.altKey && event.key.startsWith('Arrow')) {
        event.preventDefault()
        const win = state.windows.find((item) => item.id === state.activeId)
        if (!win) return
        if (event.key === 'ArrowLeft') state.snapWindow(win.id, 'left')
        else if (event.key === 'ArrowRight') state.snapWindow(win.id, 'right')
        else if (event.key === 'ArrowUp') state.toggleMaximize(win.id)
        else if (event.key === 'ArrowDown') {
          if (win.maximized) state.toggleMaximize(win.id)
          else state.minimizeWindow(win.id)
        }
        return
      }

      if (mod && !event.altKey && event.key.toLowerCase() === 'w') {
        if (state.activeId) {
          event.preventDefault()
          state.closeWindow(state.activeId)
        }
        return
      }

      if (mod && !event.altKey && event.key.toLowerCase() === 'm') {
        if (state.activeId) {
          event.preventDefault()
          state.minimizeWindow(state.activeId)
        }
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const rootClass = [
    'os-root',
    settings.reduceTransparency ? 'reduce-transparency' : '',
    settings.reduceMotion ? 'reduce-motion' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={rootClass}
      data-appearance={settings.appearance}
      data-accent={settings.accent}
      style={rootStyle}
    >
      {!booted ? (
        <BootScreen />
      ) : !accountSetupComplete ? (
        <AccountSetup />
      ) : locked ? (
        <LockScreen />
      ) : (
        <>
          <Desktop />
          {overlay === 'spotlight' ? <Spotlight /> : null}
          {overlay === 'controlCenter' ? <ControlCenter /> : null}
          {overlay === 'notificationCenter' ? <NotificationCenter /> : null}
          {overlay === 'missionControl' ? <MissionControl /> : null}
          {overlay === 'collaborators' ? <CollaboratorsPanel /> : null}
          <Toasts />
        </>
      )}
      <Dialog />
    </div>
  )
}
