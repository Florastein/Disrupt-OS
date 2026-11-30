import { Check, Copy, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useOS } from '../system/store'
import { useCollab } from '../system/hooks'
import { collab } from '../system/collab'
import { copyText, useWindowTitle } from './shared'
import { BrandMark } from '../components/BrandMark'

export function AboutApp({ windowId }: { windowId: string }) {
  const settings = useOS((s) => s.settings)
  const openApp = useOS((s) => s.openApp)
  const notify = useOS((s) => s.notify)
  const snap = useCollab()
  const [copied, setCopied] = useState(false)
  useWindowTitle(windowId, 'About This OS')

  const platformInfo = [
    ['Version', '1.0.0 “Liquid”'],
    ['Build', 'disrupt-web · 2026.11'],
    ['Runtime', 'React 18 + Vite + TypeScript'],
    ['Kernel', 'lumen-wasm 1.4 (sandboxed)'],
    ['Shell', 'bash 5.2 compatible'],
    ['Filesystem', 'Per-workspace virtual FS · 512 MB'],
  ]
  const sessionInfo = [
    ['Collaboration', `${snap.status} · ${snap.collaborators.length} connected`],
    ['User', `${settings.displayName} · ws${useOS.getState().workspace}`],
  ]
  const info = [...platformInfo, ...sessionInfo]

  const copy = async () => {
    const text = [
      'Disrupt OS 1.0 “Liquid”',
      ...info.map(([label, value]) => `${label}: ${value}`),
      `Server: ${collab.serverUrl}`,
    ].join('\n')
    const ok = await copyText(text)
    setCopied(ok)
    notify(ok ? 'System information copied' : 'Could not copy', ok ? 'Paste it anywhere.' : text, 'about')
    window.setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="app">
      <div className="about-app">
        <header className="about-overview">
          <div className="about-logo" aria-hidden="true">
            <BrandMark size={52} />
          </div>
          <div className="about-heading">
            <p className="about-eyebrow">ABOUT THIS SYSTEM</p>
            <h1 className="about-name">Disrupt OS</h1>
            <p className="about-version">Version 1.0.0 “Liquid”</p>
          </div>
          <p className="about-desc">
            Disrupt OS is a browser-based desktop environment with apps for files, terminal, notes, and collaboration.
            Each workspace keeps its own virtual files and conversations.
          </p>
        </header>

        <div className="about-details">
          <section className="about-panel" aria-labelledby="about-platform-title">
            <h2 id="about-platform-title">Platform</h2>
            <dl className="about-specs">
              {platformInfo.map(([label, value]) => (
                <div key={label} className="about-spec">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="about-panel" aria-labelledby="about-session-title">
            <h2 id="about-session-title">Current session</h2>
            <dl className="about-specs">
              {sessionInfo.map(([label, value]) => (
                <div key={label} className="about-spec">
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <footer className="about-foot">
          <button className="btn btn-sm" onClick={() => void copy()}>
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy info'}
          </button>
          <button className="btn btn-sm" onClick={() => openApp('welcome')}>
            <Sparkles size={12} /> Disrupt Tour
          </button>
          <span className="status-spacer" />
          <span>© 2026 Disrupt Labs · Sandboxed demo</span>
        </footer>
      </div>
    </div>
  )
}
