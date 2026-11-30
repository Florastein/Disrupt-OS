import { Link2, Radio, Users, X } from 'lucide-react'
import { useCollab } from '../system/hooks'
import { useOS } from '../system/store'
import { collab } from '../system/collab'
import { Avatar } from '../components/ui'
import { copyText } from '../apps/shared'
import { APPS } from '../system/apps'
import type { AppId } from '../system/types'

export function CollaboratorsPanel() {
  const snap = useCollab()
  const setWorkspace = useOS((s) => s.setWorkspace)
  const setOverlay = useOS((s) => s.setOverlay)
  const notify = useOS((s) => s.notify)

  const people = [...snap.collaborators].sort((a, b) => {
    if (a.id === snap.selfId) return -1
    if (b.id === snap.selfId) return 1
    return a.joinedAt - b.joinedAt
  })

  const invite = async () => {
    const ok = await copyText(collab.shareUrl())
    notify(ok ? 'Invite link copied' : 'Could not copy invite', ok ? 'Share it with a teammate to collaborate live.' : collab.shareUrl(), 'notes')
  }

  const statusLabel =
    snap.status === 'connected'
      ? 'Live via WebSocket'
      : snap.status === 'local'
        ? 'Peers on this browser only'
        : snap.status === 'connecting'
          ? 'Connecting to room…'
          : 'Offline — data stays local'

  return (
    <>
      <div className="panel-scrim" onPointerDown={() => setOverlay(null)} />
      <aside className="collab-panel" role="dialog" aria-label="Collaborators">
        <div className="collab-head">
          <span className="collab-head-icon">
            <Users size={18} />
          </span>
          <div>
            <div className="collab-title">Collaborators</div>
            <div className="collab-sub">Live room · {people.length} online</div>
          </div>
          <div className="cc-head-spacer" />
          <button className="icon-btn" onClick={() => setOverlay(null)} aria-label="Close collaborators">
            <X size={16} />
          </button>
        </div>

        <div className="collab-list">
          {people.map((person) => {
            const self = person.id === snap.selfId
            const app = person.app !== 'desktop' ? APPS[person.app as AppId]?.name : null
            return (
              <div key={person.id} className={`people-row ${self ? 'is-self' : ''}`}>
                <Avatar name={person.name} color={person.color} size={34} />
                <button
                  className="people-main"
                  onClick={() => {
                    if (self) return
                    setWorkspace(person.workspace)
                    setOverlay(null)
                  }}
                  disabled={self}
                >
                  <span className="people-name">
                    {person.name}
                    {self ? <span className="people-tag">You</span> : null}
                    {person.typing ? <span className="people-typing">typing…</span> : null}
                  </span>
                  <span className="people-sub">
                    {app ? `In ${app}` : 'On the desktop'} · Workspace {person.workspace}
                  </span>
                </button>
                <span className="people-ws">ws{person.workspace}</span>
              </div>
            )
          })}
          {people.length <= 1 ? (
            <div className="collab-empty">
              You’re the only one here. Copy the invite link and open it in another browser to see live cursors, shared notes and chat.
            </div>
          ) : null}
        </div>

        <div className="collab-foot">
          <span className={`collab-status is-${snap.status}`}>
            <Radio size={13} />
            {statusLabel}
          </span>
          <div className="cc-head-spacer" />
          <button className="btn btn-sm" onClick={() => void invite()}>
            <Link2 size={13} />
            Invite
          </button>
        </div>
      </aside>
    </>
  )
}
