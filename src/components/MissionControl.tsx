import { Plus } from 'lucide-react'
import { useOS } from '../system/store'
import { WallpaperThumb } from './Wallpaper'

export function MissionControl() {
  const settings = useOS((s) => s.settings)
  const windows = useOS((s) => s.windows)
  const workspace = useOS((s) => s.workspace)
  const setWorkspace = useOS((s) => s.setWorkspace)
  const setWorkspaceCount = useOS((s) => s.setWorkspaceCount)
  const setOverlay = useOS((s) => s.setOverlay)

  const spaces = Array.from({ length: settings.workspaceCount }, (_, index) => index + 1)
  const total = windows.length

  const addWorkspace = () => {
    if (settings.workspaceCount >= 4) return
    setWorkspaceCount(settings.workspaceCount + 1)
    setWorkspace(settings.workspaceCount + 1)
    setOverlay(null)
  }

  return (
    <div className="mission" role="dialog" aria-label="Mission Control">
      <div className="mission-head">
        <div>
          <div className="mission-title">Mission Control</div>
          <div className="mission-sub">
            {spaces.length} {spaces.length === 1 ? 'workspace' : 'workspaces'} · {total} open {total === 1 ? 'window' : 'windows'}
          </div>
        </div>
        <div className="mission-head-spacer" />
        <button className="btn" onClick={() => setOverlay(null)}>
          Done
        </button>
      </div>

      <div className="mission-grid">
        {spaces.map((space) => {
          const wins = windows.filter((win) => win.workspace === space)
          return (
            <button
              key={space}
              className={`mission-card ${space === workspace ? 'is-active' : ''}`}
              onClick={() => {
                setWorkspace(space)
                setOverlay(null)
              }}
              aria-label={`Switch to workspace ${space}`}
            >
              <div className="mission-preview">
                <WallpaperThumb id={settings.wallpaper} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
                <div className="mission-wins">
                  {wins.length === 0 ? (
                    <div className="mission-win mission-win--empty">Empty workspace</div>
                  ) : (
                    wins.slice(0, 4).map((win) => (
                      <div key={win.id} className="mission-win">
                        {win.title}
                      </div>
                    ))
                  )}
                  {wins.length > 4 ? <div className="mission-win mission-win--empty">+{wins.length - 4} more</div> : null}
                </div>
              </div>
              <div className="mission-meta">
                <span className={`ws-dot ${space === workspace ? 'is-active' : ''}`} />
                <span className="mission-name">Workspace {space}</span>
                <span className="mission-meta-spacer" />
                <span className="mission-count">
                  {wins.length} {wins.length === 1 ? 'window' : 'windows'}
                </span>
              </div>
            </button>
          )
        })}

        {settings.workspaceCount < 4 ? (
          <button className="mission-new" onClick={addWorkspace}>
            <Plus size={26} />
            <span>New Workspace</span>
          </button>
        ) : null}
      </div>
    </div>
  )
}
