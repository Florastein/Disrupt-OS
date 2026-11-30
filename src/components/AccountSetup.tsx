import { useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { ArrowRight, UserRound } from 'lucide-react'
import { useOS } from '../system/store'
import { lockSession } from '../system/session'
import { BrandMark } from './BrandMark'
import { wallpaperImage } from './Wallpaper'

export function AccountSetup() {
  const finishAccountSetup = useOS((state) => state.finishAccountSetup)
  const [displayName, setDisplayName] = useState('')
  const nameInput = useRef<HTMLInputElement>(null)

  const finish = (name: string) => {
    lockSession()
    finishAccountSetup(name)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = displayName.trim()
    if (name.length < 2) {
      nameInput.current?.setCustomValidity('Enter at least two characters for your display name.')
      nameInput.current?.reportValidity()
      nameInput.current?.focus()
      return
    }
    nameInput.current?.setCustomValidity('')
    finish(name)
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
          Create a local account with a display name. Your profile stays in this browser; no password or online account is needed.
        </p>

        <form className="account-setup-form" onSubmit={submit}>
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
              enterKeyHint="done"
            />
          </div>
          <button className="account-setup-create" type="submit">
            Create local account <ArrowRight size={15} />
          </button>
        </form>

        <div className="account-setup-divider"><span>or</span></div>
        <button className="account-setup-guest" type="button" onClick={() => finish('Guest')}>
          Continue as Guest
        </button>
        <p className="account-setup-footnote">Guest access goes straight to the lock screen. You can change your name later in Settings.</p>
      </section>
    </main>
  )
}
