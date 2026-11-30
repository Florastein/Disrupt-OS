import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Check,
  Copy,
  HardDrive,
  Info,
  Keyboard,
  Monitor,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
  UserRound,
  Users,
} from 'lucide-react'
import { ACCENTS, AVATAR_COLORS, WALLPAPERS } from '../system/apps'
import { HOME, humanSize, nodeSize } from '../system/fs'
import { useOS } from '../system/store'
import type { AccentId, WallpaperId } from '../system/types'
import { useCollab } from '../system/hooks'
import { collab } from '../system/collab'
import { lockSession } from '../system/session'
import { Avatar, formatDateLong, modKey } from '../components/ui'
import { WallpaperThumb } from '../components/Wallpaper'
import { copyText, useWindowTitle } from './shared'

type Section = 'profile' | 'appearance' | 'desktop' | 'terminal' | 'collab' | 'shortcuts' | 'about'

const NAV: Array<{ id: Section; label: string; icon: typeof Palette }> = [
  { id: 'profile', label: 'Profile', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'desktop', label: 'Desktop & Dock', icon: Monitor },
  { id: 'terminal', label: 'Terminal', icon: SquareTerminal },
  { id: 'collab', label: 'Collaboration', icon: Users },
  { id: 'shortcuts', label: 'Keyboard', icon: Keyboard },
  { id: 'about', label: 'Storage & About', icon: HardDrive },
]

function Switch({ on, onChange, label }: { on: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      className={`switch ${on ? 'is-on' : ''}`}
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
    />
  )
}

function Row({
  label,
  desc,
  children,
}: {
  label: string
  desc?: string
  children: ReactNode
}) {
  return (
    <div className="setting-row">
      <div className="setting-text">
        <div className="setting-label">{label}</div>
        {desc ? <div className="setting-desc">{desc}</div> : null}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  )
}

export function SettingsApp({ windowId, workspace }: { windowId: string; workspace: number }) {
  const settings = useOS((s) => s.settings)
  const updateSettings = useOS((s) => s.updateSettings)
  const setWorkspaceCount = useOS((s) => s.setWorkspaceCount)
  const resetWorkspace = useOS((s) => s.resetWorkspace)
  const confirm = useOS((s) => s.confirm)
  const notify = useOS((s) => s.notify)
  const root = useOS((s) => s.filesystems[workspace])
  const openApp = useOS((s) => s.openApp)
  const snap = useCollab()
  const [section, setSection] = useState<Section>('profile')
  const [copied, setCopied] = useState(false)

  useWindowTitle(windowId, 'Settings')

  const usage = root ? nodeSize(root) : 0
  const quota = 512 * 1024 * 1024

  const share = async () => {
    const ok = await copyText(collab.shareUrl())
    setCopied(ok)
    notify(ok ? 'Invite link copied' : 'Could not copy link', ok ? 'Share it with a teammate to sync this room.' : collab.shareUrl(), 'settings')
    window.setTimeout(() => setCopied(false), 1600)
  }

  const reset = async () => {
    const ok = await confirm({
      title: `Reset workspace ${workspace}?`,
      body: 'Files in this workspace return to the original seed. Shared notes and chat are not affected.',
      confirmLabel: 'Reset Files',
      destructive: true,
    })
    if (!ok) return
    resetWorkspace(workspace)
    notify('Workspace restored', `Workspace ${workspace} files were reset.`, 'settings')
  }

  return (
    <div className="app settings">
      <aside className="settings-nav">
        <div className="settings-profile-mini">
          <Avatar name={settings.displayName} color={settings.userColor} size={34} />
          <div>
            <div className="settings-profile-name">{settings.displayName}</div>
            <div className="settings-profile-sub">Workspace {workspace} · sandbox</div>
          </div>
        </div>

        {NAV.map((item) => (
          <button
            key={item.id}
            className={`side-item ${section === item.id ? 'is-active' : ''}`}
            onClick={() => setSection(item.id)}
          >
            <item.icon size={14} />
            <span>{item.label}</span>
          </button>
        ))}

        <div className="side-group" style={{ marginTop: 'auto' }}>
          <div className="side-title">Session</div>
          <button className="side-item" onClick={() => lockSession()}>
            <ShieldCheck size={14} />
            <span>Lock Screen</span>
          </button>
          <button className="side-item" onClick={() => openApp('welcome')}>
            <Sparkles size={14} />
            <span>Disrupt Tour</span>
          </button>
        </div>
      </aside>

      <div className="settings-content">
        {section === 'profile' && (
          <>
            <div className="settings-hero">
              <h2>Profile</h2>
              <p>How you appear to collaborators in this room.</p>
            </div>
            <div className="settings-section">
              <div className="settings-card">
                <div className="profile-hero">
                  <Avatar name={settings.displayName} color={settings.userColor} size={58} />
                  <div>
                    <input
                      className="profile-name-input"
                      value={settings.displayName}
                      onChange={(event) => updateSettings({ displayName: event.target.value.slice(0, 28) || 'Guest' })}
                      aria-label="Display name"
                    />
                    <div className="setting-desc">Visible in Shared Notes, Chat, and the menu bar presence stack.</div>
                  </div>
                </div>
                <Row label="Avatar color" desc="Used across presence and messages.">
                  <div className="swatches">
                    {AVATAR_COLORS.map((color) => (
                      <button
                        key={color}
                        className={`swatch ${settings.userColor === color ? 'is-selected' : ''}`}
                        style={{ background: color }}
                        onClick={() => updateSettings({ userColor: color })}
                        aria-label={`Avatar color ${color}`}
                      />
                    ))}
                  </div>
                </Row>
              </div>
            </div>
          </>
        )}

        {section === 'appearance' && (
          <>
            <div className="settings-hero">
              <h2>Appearance</h2>
              <p>Wallpaper, accent, and the density of glass.</p>
            </div>

            <div className="settings-section">
              <div className="settings-heading">Wallpaper</div>
              <div className="settings-card">
                <div className="wallpaper-grid">
                  {WALLPAPERS.map((wallpaper) => (
                    <button
                      key={wallpaper.id}
                      className={`wallpaper-choice ${settings.wallpaper === wallpaper.id ? 'is-selected' : ''}`}
                      onClick={() => updateSettings({ wallpaper: wallpaper.id as WallpaperId })}
                    >
                      <WallpaperThumb id={wallpaper.id as WallpaperId} className="thumb" />
                      <span>{wallpaper.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-heading">Accent color</div>
              <div className="settings-card">
                <Row label="System accent" desc="Buttons, focus rings, and running indicators.">
                  <div className="swatches">
                    {ACCENTS.map((accent) => (
                      <button
                        key={accent.id}
                        className={`swatch ${settings.accent === accent.id ? 'is-selected' : ''}`}
                        style={{ background: accent.color }}
                        onClick={() => updateSettings({ accent: accent.id as AccentId })}
                        aria-label={`${accent.name} accent`}
                      />
                    ))}
                  </div>
                </Row>
                <Row label="Theme" desc="Dark is the default liquid glass environment.">
                  <div className="segmented">
                    <button className={settings.appearance === 'dark' ? 'is-active' : ''} onClick={() => updateSettings({ appearance: 'dark' })}>
                      Dark
                    </button>
                    <button className={settings.appearance === 'light' ? 'is-active' : ''} onClick={() => updateSettings({ appearance: 'light' })}>
                      Light
                    </button>
                  </div>
                </Row>
                <Row label="Glass intensity" desc="More glass means more blur and translucency.">
                  <input
                    className="slider"
                    type="range"
                    min={0}
                    max={100}
                    value={settings.glassIntensity}
                    onChange={(event) => updateSettings({ glassIntensity: Number(event.target.value) })}
                    aria-label="Glass intensity"
                  />
                  <span className="setting-value">{settings.glassIntensity}%</span>
                </Row>
                <Row label="Display brightness" desc="Dim the composited desktop.">
                  <input
                    className="slider"
                    type="range"
                    min={35}
                    max={100}
                    value={settings.brightness}
                    onChange={(event) => updateSettings({ brightness: Number(event.target.value) })}
                    aria-label="Brightness"
                  />
                  <span className="setting-value">{settings.brightness}%</span>
                </Row>
                <Row label="Reduce transparency" desc="Use solid panels for readability.">
                  <Switch
                    on={settings.reduceTransparency}
                    onChange={(value) => updateSettings({ reduceTransparency: value })}
                    label="Reduce transparency"
                  />
                </Row>
                <Row label="Reduce motion" desc="Disable drifting wallpaper and window animations.">
                  <Switch
                    on={settings.reduceMotion}
                    onChange={(value) => updateSettings({ reduceMotion: value })}
                    label="Reduce motion"
                  />
                </Row>
              </div>
            </div>
          </>
        )}

        {section === 'desktop' && (
          <>
            <div className="settings-hero">
              <h2>Desktop &amp; Dock</h2>
              <p>Workspaces, widgets, and window behavior.</p>
            </div>
            <div className="settings-section">
              <div className="settings-heading">Workspaces</div>
              <div className="settings-card">
                <Row label="Workspace count" desc="Each workspace has its own filesystem, notes, and chat room.">
                  <div className="segmented">
                    {[2, 3, 4].map((count) => (
                      <button
                        key={count}
                        className={settings.workspaceCount === count ? 'is-active' : ''}
                        onClick={() => setWorkspaceCount(count)}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </Row>
                <Row label="Desktop widgets" desc="Clock, shared note preview, and system vitals.">
                  <Switch
                    on={settings.showWidgets}
                    onChange={(value) => updateSettings({ showWidgets: value })}
                    label="Desktop widgets"
                  />
                </Row>
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-heading">Dock</div>
              <div className="settings-card">
                <Row label="Dock size" desc="Applies instantly to the desktop dock.">
                  <input
                    className="slider"
                    type="range"
                    min={44}
                    max={72}
                    value={settings.dockSize}
                    onChange={(event) => updateSettings({ dockSize: Number(event.target.value) })}
                    aria-label="Dock size"
                  />
                  <span className="setting-value">{settings.dockSize}px</span>
                </Row>
                <Row label="Magnification" desc="Icons grow as the pointer passes over them.">
                  <Switch
                    on={settings.dockMagnify}
                    onChange={(value) => updateSettings({ dockMagnify: value })}
                    label="Dock magnification"
                  />
                </Row>
                <Row label="Confirm destructive actions" desc="Ask before moving items to Trash or deleting recursively.">
                  <Switch
                    on={settings.confirmDestructive}
                    onChange={(value) => updateSettings({ confirmDestructive: value })}
                    label="Confirm destructive actions"
                  />
                </Row>
              </div>
            </div>
          </>
        )}

        {section === 'terminal' && (
          <>
            <div className="settings-hero">
              <h2>Terminal</h2>
              <p>A modular shell confined to the workspace sandbox.</p>
            </div>
            <div className="settings-section">
              <div className="settings-card">
                <Row label="Font size" desc="Applies to the terminal screen and prompt.">
                  <input
                    className="slider"
                    type="range"
                    min={11}
                    max={17}
                    step={0.5}
                    value={settings.terminalFontSize}
                    onChange={(event) => updateSettings({ terminalFontSize: Number(event.target.value) })}
                    aria-label="Terminal font size"
                  />
                  <span className="setting-value">{settings.terminalFontSize}px</span>
                </Row>
                <Row label="Shell" desc="Interactive sandboxed bash-compatible runtime.">
                  <span className="setting-value">bash 5.2 · lumen-wasm</span>
                </Row>
              </div>
            </div>
            <div className="security-note">
              <ShieldCheck />
              <div>
                Commands operate only on this workspace's virtual filesystem. They never touch the host machine.
                <br />
                Sudo and package installs require a session password prompt, shown in a secure sandbox dialog.
              </div>
            </div>
          </>
        )}

        {section === 'collab' && (
          <>
            <div className="settings-hero">
              <h2>Collaboration</h2>
              <p>Presence, shared notes, and chat across connected sessions.</p>
            </div>
            <div className="settings-section">
              <div className="settings-heading">Room status</div>
              <div className="settings-card">
                <Row label="Transport" desc={collab.serverUrl}>
                  <span className={`term-badge ${snap.status === 'connected' ? 'term-badge--safe' : ''}`}>
                    <span className="dot" />
                    {snap.status === 'connected' ? 'WebSocket live' : snap.status === 'local' ? 'Broadcast local' : 'Connecting'}
                  </span>
                </Row>
                <Row label="Invite link" desc="Open in another tab or browser to join this room.">
                  <button className="btn btn-sm" onClick={() => void share()}>
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy link'}
                  </button>
                </Row>
                <Row label="Shared notes" desc={`Notes are stored in the Yjs room for workspace ${workspace}.`}>
                  <button className="btn btn-sm" onClick={() => openApp('notes')}>
                    Open Notes
                  </button>
                </Row>
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-heading">People in this room ({snap.collaborators.length})</div>
              <div className="settings-card">
                {snap.collaborators.length === 0 ? (
                  <div className="empty-state" style={{ padding: 26 }}>
                    <Users size={24} />
                    <h4>Nobody else here yet</h4>
                    <p>Share the link above and open it in a second browser.</p>
                  </div>
                ) : (
                  snap.collaborators.map((person) => (
                    <div key={person.id} className="people-row">
                      <Avatar name={person.name} color={person.color} size={28} />
                      <div>
                        <div className="people-name">
                          {person.name}
                          {person.id === snap.selfId ? ' (you)' : ''}
                        </div>
                        <div className="people-sub">
                          Workspace {person.workspace} · {person.app || 'desktop'} · joined {formatDateLong(new Date(person.joinedAt || Date.now()))}
                        </div>
                      </div>
                      <div className="people-spacer" />
                      <span className="term-badge">
                        <span className="dot" style={{ background: person.workspace === workspace ? 'var(--success)' : 'var(--text-3)' }} />
                        {person.workspace === workspace ? 'same ws' : `ws${person.workspace}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {section === 'shortcuts' && (
          <>
            <div className="settings-hero">
              <h2>Keyboard</h2>
              <p>Desktop shortcuts available anywhere.</p>
            </div>
            <div className="settings-section">
              <div className="settings-card" style={{ display: 'grid', gridTemplateColumns: '1fr auto' }}>
                {[
                  ['Spotlight search', `${modKey()} K`],
                  ['Close window', `${modKey()} W`],
                  ['Minimize window', `${modKey()} M`],
                  ['Mission Control', 'F3'],
                  ['Switch workspace', 'Ctrl 1–4'],
                  ['Previous / next workspace', 'Ctrl ← →'],
                  ['Open Terminal', 'Ctrl + `'],
                  ['Lock screen', `${modKey()} Alt Q`],
                  ['Open Settings', `${modKey()} ,`],
                  ['Quick look', 'Space'],
                ].map(([label, keys]) => (
                  <div className="kbd-row" key={label}>
                    <span>{label}</span>
                    <span className="keys">
                      {keys.split(' ').map((key) => (
                        <kbd key={key} className="kbd">
                          {key}
                        </kbd>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {section === 'about' && (
          <>
            <div className="settings-hero">
              <h2>Storage &amp; About</h2>
              <p>Workspace usage and system information.</p>
            </div>
            <div className="settings-section">
              <div className="settings-heading">Workspace {workspace} storage</div>
              <div className="settings-card" style={{ padding: 16 }}>
                <div className="storage-bar">
                  <span style={{ width: `${Math.min(100, (usage / quota) * 100)}%` }} />
                </div>
                <div className="storage-legend">
                  {humanSize(usage)} used of 512 MB · {HOME}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                  <button className="btn btn-sm" onClick={() => void reset()}>
                    <RotateCcw size={13} /> Reset workspace files
                  </button>
                  <button className="btn btn-sm" onClick={() => openApp('about')}>
                    <Info size={13} /> About Disrupt OS
                  </button>
                </div>
              </div>
            </div>

            <div className="settings-section">
              <div className="settings-heading">System</div>
              <div className="settings-card">
                <Row label="Disrupt OS" desc="Browser-native desktop environment">
                  <span className="setting-value">1.0.0 “Liquid”</span>
                </Row>
                <Row label="Kernel" desc="Isolated workspace containers">
                  <span className="setting-value">lumen-wasm 1.4</span>
                </Row>
                <Row label="Runtime" desc="Rendering and collaboration">
                  <span className="setting-value">React 18 · Yjs</span>
                </Row>
                <div className="security-note" style={{ margin: 12 }}>
                  <ShieldCheck />
                  <div>
                    This is a simulated desktop. Nothing here reads or writes the host filesystem. Shared documents live in
                    a local Yjs room and optional WebSocket server.
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
