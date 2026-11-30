import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { motion } from 'framer-motion'
import { Lock, Power, Wifi, WifiOff } from 'lucide-react'
import { useOS } from '../system/store'
import { useNow } from '../system/hooks'
import { rememberSession } from '../system/session'
import { Avatar, formatDateLong, formatTimeShort } from './ui'
import { BrandMark } from './BrandMark'
import { wallpaperImage } from './Wallpaper'

export function LockScreen() {
  const settings = useOS((s) => s.settings)
  const unlock = useOS((s) => s.unlock)
  const updateSettings = useOS((s) => s.updateSettings)
  const [busy, setBusy] = useState(false)

  const now = useNow(1000 * 15)

  const doUnlock = () => {
    if (busy) return
    setBusy(true)
    window.setTimeout(() => {
      rememberSession()
      unlock()
    }, 420)
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        doUnlock()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  })

  return (
    <motion.div
      className="lock"
      style={{ '--wallpaper-image': `url("${wallpaperImage}")` } as CSSProperties}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, filter: 'blur(16px)' }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      onClick={doUnlock}
    >
      <div className="lock-time">{formatTimeShort(now)}</div>
      <div className="lock-date">{formatDateLong(now)}</div>

      <div className="lock-actions">
        <button
          type="button"
          className="lock-user"
          onClick={(event) => {
            event.stopPropagation()
            doUnlock()
          }}
          disabled={busy}
          aria-busy={busy || undefined}
          aria-label={`Unlock as ${settings.displayName}`}
        >
          <Avatar name={settings.displayName} color={settings.userColor} size={30} className="lock-avatar" />
          <span className="lock-name">{settings.displayName}</span>
        </button>
        <button
          type="button"
          className="lock-icon"
          onClick={(event) => {
            event.stopPropagation()
            updateSettings({ wifi: !settings.wifi })
          }}
          aria-label="Wi-Fi"
          aria-pressed={settings.wifi}
        >
          {settings.wifi ? <Wifi size={18} aria-hidden="true" /> : <WifiOff size={18} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="lock-icon"
          onClick={(event) => {
            event.stopPropagation()
            window.location.reload()
          }}
          aria-label="Restart desktop"
        >
          <Power size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="lock-foot">
        <BrandMark size={12} />
        <span>DISRUPT OS 1.0</span>
        <span>·</span>
        <Lock size={10} />
        <span>No host access</span>
      </div>
    </motion.div>
  )
}
