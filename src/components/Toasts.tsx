import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useOS } from '../system/store'
import { AppTile, formatTimeShort } from '../components/ui'

const LIFETIME = 5200

export function Toasts() {
  const notifications = useOS((s) => s.notifications)
  const dnd = useOS((s) => s.settings.dnd)
  const openApp = useOS((s) => s.openApp)
  const [visible, setVisible] = useState<string[]>([])
  const seen = useRef(new Set<string>())
  const timers = useRef(new Map<string, number>())

  useEffect(() => {
    const latest = notifications[0]
    if (!latest || seen.current.has(latest.id)) return
    seen.current.add(latest.id)
    if (dnd) return
    setVisible((current) => [latest.id, ...current].slice(0, 4))
    const timer = window.setTimeout(() => {
      setVisible((current) => current.filter((id) => id !== latest.id))
      timers.current.delete(latest.id)
    }, LIFETIME)
    timers.current.set(latest.id, timer)
  }, [notifications, dnd])

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer)
    },
    [],
  )

  const hide = (id: string) => {
    const timer = timers.current.get(id)
    if (timer) window.clearTimeout(timer)
    timers.current.delete(id)
    setVisible((current) => current.filter((item) => item !== id))
  }

  const cards = visible
    .map((id) => notifications.find((notice) => notice.id === id))
    .filter((notice): notice is NonNullable<typeof notice> => Boolean(notice))

  if (!cards.length) return null

  return (
    <div className="toasts" aria-live="polite">
      {cards.map((notice) => (
        <div
          key={notice.id}
          className="toast"
          role="status"
          onClick={() => {
            if (notice.appId) openApp(notice.appId)
            hide(notice.id)
          }}
        >
          {notice.appId ? (
            <AppTile appId={notice.appId} size={34} />
          ) : (
            <span className="toast-icon" style={{ background: 'var(--accent)' }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: '#fff' }} />
            </span>
          )}
          <div className="toast-text">
            <div className="toast-title">{notice.title}</div>
            {notice.body ? <div className="toast-body">{notice.body}</div> : null}
          </div>
          <span className="toast-time">{formatTimeShort(new Date(notice.time))}</span>
          <button
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={(event) => {
              event.stopPropagation()
              hide(notice.id)
            }}
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}
