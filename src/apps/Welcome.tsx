import { ArrowRight, Globe2, KeyRound, Layers, NotebookPen, ShieldCheck, Sparkles, SquareTerminal } from 'lucide-react'
import { useOS } from '../system/store'
import { useCollab } from '../system/hooks'
import { modKey } from '../components/ui'
import { useWindowTitle } from './shared'
import { WallpaperThumb } from '../components/Wallpaper'
import type { WallpaperId } from '../system/types'

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Liquid glass',
    desc: 'Specular highlights, real blur, and an interface that recedes until you need it.',
  },
  {
    icon: SquareTerminal,
    title: 'Sandboxed shell',
    desc: 'A modular bash-like terminal with pipes, redirection, and a virtual filesystem per workspace.',
  },
  {
    icon: Globe2,
    title: 'Live collaboration',
    desc: 'Shared notes and chat sync through Yjs, over WebSocket or local broadcast.',
  },
  {
    icon: Layers,
    title: 'Isolated workspaces',
    desc: 'Four rooms, four filesystems, four conversations. Switch without losing context.',
  },
]

export function WelcomeApp({ windowId, workspace }: { windowId: string; workspace: number }) {
  const settings = useOS((s) => s.settings)
  const openApp = useOS((s) => s.openApp)
  const snap = useCollab()
  useWindowTitle(windowId, 'Welcome to Lumen')

  return (
    <div className="app">
      <div className="welcome" style={{ flex: 1 }}>
        <div className="welcome-hero">
          <div className="welcome-eyebrow">
            <span className="dot" /> LUMEN OS 1.0 · WORKSPACE {workspace}
          </div>
          <h1 className="welcome-title">
            A calmer desktop,
            <br />
            running in your browser.
          </h1>
          <p className="welcome-lede">
            Lumen pairs an Apple-inspired liquid glass interface with the composability of a Linux desktop. Files, shell,
            notes, and chat are isolated per workspace — and shared notes sync live with everyone in the room.
          </p>
          <div className="welcome-actions">
            <button className="btn btn--primary" onClick={() => openApp('notes')}>
              <NotebookPen size={14} /> Open Shared Notes
            </button>
            <button className="btn" onClick={() => openApp('terminal')}>
              <SquareTerminal size={14} /> Launch Terminal
            </button>
            <button className="btn" onClick={() => openApp('settings')}>
              Personalize <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <div className="feature-grid">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="feature-card">
              <div className="feature-icon">
                <feature.icon size={17} />
              </div>
              <div className="feature-title">{feature.title}</div>
              <div className="feature-desc">{feature.desc}</div>
            </div>
          ))}
        </div>

        <div className="welcome-split">
          <div>
            <div className="welcome-list">
              <div className="welcome-list-row">
                <span>
                  <strong>Spotlight</strong> — jump to any app or file
                </span>
                <span className="keys">
                  <kbd className="kbd">{modKey()}</kbd>
                  <kbd className="kbd">K</kbd>
                </span>
              </div>
              <div className="welcome-list-row">
                <span>
                  <strong>Mission Control</strong> — see every workspace
                </span>
                <span className="keys">
                  <kbd className="kbd">F3</kbd>
                </span>
              </div>
              <div className="welcome-list-row">
                <span>
                  <strong>Terminal</strong> — try <code>neofetch</code> or <code>help</code>
                </span>
                <span className="keys">
                  <code>Ctrl + `</code>
                </span>
              </div>
              <div className="welcome-list-row">
                <span>
                  <strong>Invite</strong> — share this URL for live presence
                </span>
                <span className="keys">{snap.collaborators.length} online</span>
              </div>
            </div>

            <div className="security-note" style={{ marginTop: 16 }}>
              <ShieldCheck />
              <div>
                Everything is sandboxed. The shell reads and writes a virtual filesystem only — nothing on your machine
                is exposed. Files persist in this browser under <code>lumen-os-v1</code>.
              </div>
            </div>
          </div>

          <div className="welcome-card">
            <WallpaperThumb id={settings.wallpaper as WallpaperId} className="thumb" style={{ aspectRatio: '16 / 9', borderRadius: 12 }} />
            <h4>{settings.displayName}’s workspace</h4>
            <p>
              {settings.wallpaper.charAt(0).toUpperCase() + settings.wallpaper.slice(1)} wallpaper · {settings.accent} accent ·{' '}
              {settings.workspaceCount} workspaces
            </p>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-sm" onClick={() => openApp('settings')}>
                <KeyRound size={12} /> Appearance
              </button>
              <button className="btn btn-sm" onClick={() => useOS.getState().setOverlay('collaborators')}>
                <Globe2 size={12} /> Presence
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
