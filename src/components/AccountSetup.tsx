import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from 'lucide-react'
import { useOS } from '../system/store'
import { lockSession } from '../system/session'
import { createPasswordCredential } from '../system/password'
import type { PasswordCredential } from '../system/types'
import { BrandMark } from './BrandMark'
import { wallpaperImage } from './Wallpaper'

export function AccountSetup() {
  const finishAccountSetup = useOS((state) => state.finishAccountSetup)
  const [displayName, setDisplayName] = useState('')
  const [stage, setStage] = useState<1 | 2>(1)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (stage === 1) nameInput.current?.focus()
    else passwordInput.current?.focus()
  }, [stage])

  const finish = (name: string, credential: PasswordCredential | null) => {
    lockSession()
    finishAccountSetup(name, credential)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = displayName.trim()
    if (name.length < 2) {
      nameInput.current?.setCustomValidity('Enter at least two characters for your display name.')
      nameInput.current?.reportValidity()
      nameInput.current?.focus()
      return
    }
    nameInput.current?.setCustomValidity('')
    if (stage === 1) {
      setStage(2)
      return
    }

    setSubmitting(true)
    setPasswordError('')
    try {
      const credential = await createPasswordCredential(password)
      finish(name, credential)
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Could not secure this password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main
      className="account-setup"
      style={{ '--wallpaper-image': `url("${wallpaperImage}")` } as CSSProperties}
    >
      <section className="account-setup-card" aria-labelledby="account-setup-title">
        <div className="account-setup-mark"><BrandMark size={42} /></div>
        <p className="account-setup-eyebrow">DISRUPT OS · FIRST RUN</p>
        <h1 id="account-setup-title">Make this desktop yours</h1>
        <p className="account-setup-description">
          {stage === 1
            ? 'Start with the name you’d like to see across your desktop. You can continue as Guest at any time.'
            : 'Choose a password to unlock your desktop. Your account stays in this browser; no online account is needed.'}
        </p>

        <ol className="account-setup-steps" aria-label="Account setup progress">
          <li aria-current={stage === 1 ? 'step' : undefined} className={stage === 1 ? 'is-current' : 'is-complete'}>
            <span>1</span><span>Your profile</span>
          </li>
          <li aria-current={stage === 2 ? 'step' : undefined} className={stage === 2 ? 'is-current' : ''}>
            <span>2</span><span>Secure account</span>
          </li>
        </ol>

        <form className="account-setup-form" onSubmit={submit}>
          {stage === 1 ? (
            <>
              <label htmlFor="account-display-name">Display name</label>
              <div className="account-setup-input-wrap">
                <UserRound size={17} aria-hidden="true" />
                <input
                  ref={nameInput}
                  id="account-display-name"
                  name="displayName"
                  type="text"
                  autoComplete="name"
                  autoCapitalize="words"
                  maxLength={28}
                  minLength={2}
                  required
                  value={displayName}
                  onChange={(event) => {
                    event.currentTarget.setCustomValidity('')
                    setDisplayName(event.target.value)
                  }}
                  placeholder="Your name"
                  enterKeyHint="next"
                />
              </div>
              <button className="account-setup-create" type="submit">
                Continue <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              <label htmlFor="account-password">Password</label>
              <div className="account-setup-input-wrap">
                <LockKeyhole size={17} aria-hidden="true" />
                <input
                  ref={passwordInput}
                  id="account-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => {
                    event.currentTarget.setCustomValidity('')
                    setPasswordError('')
                    setPassword(event.target.value)
                  }}
                  aria-describedby="account-password-hint"
                  enterKeyHint="done"
                />
                <button
                  className="account-setup-password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                </button>
              </div>
              <span id="account-password-hint" className="account-setup-password-hint">
                At least 8 characters. Used to unlock this browser’s desktop.
              </span>
              <div className="account-setup-actions">
                <button className="account-setup-back" type="button" onClick={() => setStage(1)} disabled={submitting}>
                  Back
                </button>
                <button className="account-setup-create" type="submit" disabled={submitting}>
                  {submitting ? 'Securing password…' : 'Create account'} <ArrowRight size={15} />
                </button>
              </div>
            </>
          )}
          {passwordError ? <p className="account-setup-error" role="alert">{passwordError}</p> : null}
        </form>

        <div className="account-setup-divider"><span>or</span></div>
        <button className="account-setup-guest" type="button" onClick={() => finish('Guest', null)} disabled={submitting}>
          Continue as Guest
        </button>
        <p className="account-setup-footnote">
          Guest access skips password setup. The password protects this browser’s lock screen; workspace data remains stored in this browser.
        </p>
      </section>
    </main>
  )
}
