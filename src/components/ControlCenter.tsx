import { Bluetooth, Check, Moon, Settings2, SlidersHorizontal, SunMoon, Wifi } from 'lucide-react'
import { useCollab } from '../system/hooks'
import { useOS } from '../system/store'
import { collab } from '../system/collab'
import { Avatar } from '../components/ui'
import { copyText } from '../apps/shared'

export function ControlCenter() {
  const settings = useOS((s) => s.settings)
  const updateSettings = useOS((s) => s.updateSettings)
  const setOverlay = useOS((s) => s.setOverlay)
  const openApp = useOS((s) => s.openApp)
  const notify = useOS((s) => s.notify)
  const snap = useCollab()

  const close = () => setOverlay(null)

  const invite = async () => {
    const ok = await copyText(collab.shareUrl())
    notify(ok ? 'Invite link copied' : 'Could not copy invite', ok ? 'Open it in another browser to collaborate.' : collab.shareUrl(), 'notes')
  }

  const tiles = [
    {
      id: 'wifi',
      icon: Wifi,
      name: 'Wi-Fi',
      state: settings.wifi ? 'Disrupt-5G' : 'Off',
      on: settings.wifi,
      toggle: () => updateSettings({ wifi: !settings.wifi }),
    },
    {
      id: 'bluetooth',
      icon: Bluetooth,
      name: 'Bluetooth',
      state: settings.bluetooth ? 'On' : 'Off',
      on: settings.bluetooth,
      toggle: () => updateSettings({ bluetooth: !settings.bluetooth }),
    },
    {
      id: 'focus',
      icon: Moon,
      name: 'Focus',
      state: settings.dnd ? 'Do Not Disturb' : 'Off',
      on: settings.dnd,
      toggle: () => {
        updateSettings({ dnd: !settings.dnd })
        if (!settings.dnd) notify('Focus on', 'Toast notifications are paused. They still appear in Notification Center.', 'settings')
      },
    },
    {
      id: 'appearance',
      icon: SunMoon,
      name: 'Appearance',
      state: settings.appearance === 'dark' ? 'Dark' : 'Light',
      on: settings.appearance === 'dark',
      toggle: () => updateSettings({ appearance: settings.appearance === 'dark' ? 'light' : 'dark' }),
    },
  ]

  return (
    <>
      <div className="panel-scrim" onPointerDown={close} />
      <aside className="control-center" role="dialog" aria-label="Control Center">
        <div className="cc-head">
          <Avatar name={settings.displayName} color={settings.userColor} size={32} />
          <div>
            <div className="cc-name">{settings.displayName}</div>
            <div className="cc-sub">
              Workspace {useOS.getState().workspace} · {snap.status === 'connected' ? 'Connected' : snap.status}
            </div>
          </div>
          <div className="cc-head-spacer" />
          <button className="icon-btn" onClick={() => { close(); openApp('settings') }} aria-label="Open Settings">
            <Settings2 size={16} />
          </button>
        </div>

        <div className="cc-grid">
          {tiles.map((tile) => (
            <button
              key={tile.id}
              className={`cc-tile ${tile.on ? 'is-on' : ''}`}
              onClick={tile.toggle}
              aria-pressed={tile.on}
            >
              <span className="cc-tile-icon">
                <tile.icon size={15} />
              </span>
              <span className="cc-tile-text">
                <span className="cc-tile-name">{tile.name}</span>
                <span className="cc-tile-state">{tile.state}</span>
              </span>
              {tile.on ? <Check size={13} style={{ marginLeft: 'auto' }} /> : null}
            </button>
          ))}
        </div>

        <div className="cc-slider">
          <label htmlFor="cc-brightness">
            <SlidersHorizontal size={13} /> Brightness <span>{settings.brightness}%</span>
          </label>
          <input
            id="cc-brightness"
            className="slider"
            type="range"
            min={35}
            max={100}
            value={settings.brightness}
            onChange={(event) => updateSettings({ brightness: Number(event.target.value) })}
          />
        </div>

        <div className="cc-slider">
          <label htmlFor="cc-volume">
            <span aria-hidden>◔</span> Volume <span>{settings.volume}%</span>
          </label>
          <input
            id="cc-volume"
            className="slider"
            type="range"
            min={0}
            max={100}
            value={settings.volume}
            onChange={(event) => updateSettings({ volume: Number(event.target.value) })}
          />
        </div>

        <div className="cc-collab">
          <span className="dot" style={{ background: snap.status === 'connected' ? 'var(--success)' : 'var(--warning)' }} />
          <span>
            <strong style={{ color: 'var(--text)' }}>{snap.collaborators.length}</strong> connected
          </span>
          <button className="cc-collab-link" onClick={() => { close(); setOverlay('collaborators') }}>
            View
          </button>
          <span className="cc-head-spacer" />
          <button className="btn btn-sm" onClick={() => void invite()}>
            Invite
          </button>
        </div>
      </aside>
    </>
  )
}
