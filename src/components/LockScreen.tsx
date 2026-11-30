import { useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Lock, Power, Wifi, WifiOff } from 'lucide-react'
import { useOS } from '../system/store'
import { useNow } from '../system/hooks'
import { rememberSession } from '../system/session'
import { verifyPassword } from '../system/password'
import { Avatar, formatDateLong, formatTimeShort } from './ui'
import { BrandMark } from './BrandMark'
import { wallpaperImage } from './Wallpaper'

export function LockScreen() {
  const settings = useOS((s) => s.settings)
  const credential = useOS((s) => s.accountCredential)
  const unlock = useOS((s) => s.unlock)
  const updateSettings = useOS((s) => s.updateSettings)
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const passwordInput = useRef<HTMLInputElement>(null)

  const now = useNow(1000 * 15)

  const doUnlock = () => {
    if (busy || credential) return
    setBusy(true)
    window.setTimeout(() => {
      rememberSession()
      unlock()
    }, 420)
  }

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!credential || busy) return
    setBusy(true)
    setPasswordError('')
    let authenticated = false
    try {
      authenticated = await verifyPassword(password, credential)
      if (!authenticated) {
        setPasswordError('That password did not match. Try again.')
        setPassword('')
        window.setTimeout(() => passwordInput.current?.focus(), 0)
        return
      }
      rememberSession()
      window.setTimeout(unlock, 260)
    } catch {
      setPasswordError('Could not verify the password in this browser.')
    } finally {
      if (!authenticated) setBusy(false)
    }
  }

  const userIdentity = (
    <>
      <Avatar name={settings.displayName} color={settings.userColor} size={30} className="lock-avatar" />
      <span className="lock-name">{settings.displayName}</span>
    </>
  )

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

      {credential ? (
        <form className="lock-password-form" onSubmit={submitPassword} onClick={(event) => event.stopPropagation()}>
          <label className="sr-only" htmlFor="lock-password">Account password</label>
          <div className="lock-password-field">
            <input
              ref={passwordInput}
              id="lock-password"
              name="current-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPasswordError('')
                setPassword(event.target.value)
              }}
              aria-describedby={passwordError ? 'lock-password-error' : undefined}
              aria-invalid={Boolean(passwordError) || undefined}
              placeholder="Password"
              autoFocus
              required
            />
            <button
              type="button"
              className="lock-password-toggle"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
            </button>
          </div>
          {passwordError ? <p id="lock-password-error" className="lock-password-error" role="alert">{passwordError}</p> : null}
          <button className="lock-password-submit" type="submit" disabled={busy}>
            {busy ? 'Unlocking…' : 'Unlock'}
          </button>
        </form>
      ) : null}

      <div className="lock-actions">
        {credential ? (
          <div className="lock-user">{userIdentity}</div>
        ) : (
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
            {userIdentity}
          </button>
        )}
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
