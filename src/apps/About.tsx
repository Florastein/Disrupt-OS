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

  const info = [
    ['Version', '1.0.0 “Liquid”'],
    ['Build', 'disrupt-web · 2026.11'],
    ['Runtime', 'React 18 + Vite + TypeScript'],
    ['Kernel', 'lumen-wasm 1.4 (sandboxed)'],
    ['Shell', 'bash 5.2 compatible'],
    ['Collaboration', `${snap.status} · ${snap.collaborators.length} connected`],
    ['Filesystem', 'Per-workspace virtual FS · 512 MB'],
    ['User', `${settings.displayName} · ws${useOS.getState().workspace}`],
  ]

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
        <div className="about-logo">
          <BrandMark size={56} />
        </div>
        <div className="about-name">Disrupt OS</div>
        <div className="about-version">Version 1.0.0 “Liquid”</div>
        <div className="about-desc">
          A browser-native desktop with a liquid glass interface, isolated Linux-style workspaces, a sandboxed modular
          terminal, and real-time collaboration. Built for clarity over chrome.
        </div>

        <div className="about-specs">
          {info.map(([label, value]) => (
            <div key={label} className="about-spec">
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>

        <div className="about-foot">
          <button className="btn btn-sm" onClick={() => void copy()}>
            {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy info'}
          </button>
          <button className="btn btn-sm" onClick={() => openApp('welcome')}>
            <Sparkles size={12} /> Disrupt Tour
          </button>
          <span className="status-spacer" />
          <span>© 2026 Disrupt Labs · Sandboxed demo</span>
        </div>
      </div>
    </div>
  )
}
