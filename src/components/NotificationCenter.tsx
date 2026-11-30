import { X } from 'lucide-react'
import { useOS } from '../system/store'
import { AppTile, relativeTime } from '../components/ui'

export function NotificationCenter() {
  const notifications = useOS((s) => s.notifications)
  const markAllRead = useOS((s) => s.markAllRead)
  const clearNotices = useOS((s) => s.clearNotices)
  const openApp = useOS((s) => s.openApp)
  const setOverlay = useOS((s) => s.setOverlay)
  const unread = notifications.filter((notice) => !notice.read).length

  return (
    <>
      <div className="panel-scrim" onPointerDown={() => setOverlay(null)} />
      <aside className="notification-center" role="dialog" aria-label="Notification Center">
        <div className="nc-head">
          <div className="nc-title">Notifications</div>
          {unread > 0 ? <span className="nc-count">{unread}</span> : null}
          <div className="cc-head-spacer" />
          {notifications.length > 0 ? (
            <button className="nc-clear" onClick={() => { markAllRead(); clearNotices() }}>
              Clear
            </button>
          ) : null}
          <button className="icon-btn" onClick={() => setOverlay(null)} aria-label="Close notifications">
            <X size={15} />
          </button>
        </div>

        <div className="nc-list">
          {notifications.length === 0 ? (
            <div className="nc-empty">You’re all caught up. Activity from apps and collaborators will appear here.</div>
          ) : (
            notifications.map((notice) => (
              <button
                key={notice.id}
                className={`nc-item ${notice.read ? '' : 'is-unread'}`}
                onClick={() => {
                  if (notice.appId) {
                    setOverlay(null)
                    openApp(notice.appId)
                  }
                }}
              >
                {notice.appId ? <AppTile appId={notice.appId} size={30} /> : <span className="nc-icon" style={{ background: 'var(--accent)' }}>•</span>}
                <span style={{ minWidth: 0, flex: 1 }}>
                  <span className="nc-title-text" style={{ display: 'block' }}>{notice.title}</span>
                  {notice.body ? <span className="nc-body" style={{ display: 'block' }}>{notice.body}</span> : null}
                </span>
                <span className="nc-time">{relativeTime(notice.time)}</span>
              </button>
            ))
          )}
        </div>
      </aside>
    </>
  )
}
