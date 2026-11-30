import { useEffect, useRef, useState } from 'react'
import { Check, Eye, PencilLine, Share2, Users } from 'lucide-react'
import { useSharedNotes, useNotesTitle, useCollab } from '../system/hooks'
import { collab } from '../system/collab'
import { useOS } from '../system/store'
import { useWindowTitle, copyText } from './shared'
import { Markdown } from './Editor'
import { Avatar } from '../components/ui'

export function NotesApp({ windowId, workspace }: { windowId: string; workspace: number }) {
  const notify = useOS((s) => s.notify)
  const [value, updateValue] = useSharedNotes(workspace)
  const title = useNotesTitle(workspace)
  const snap = useCollab()
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const typingTimer = useRef<number | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useWindowTitle(windowId, title)

  const here = snap.collaborators.filter((person) => person.workspace === workspace)
  const typing = here.filter((person) => person.typing && person.id !== snap.selfId)
  const others = snap.collaborators.filter((person) => person.id !== snap.selfId)

  useEffect(() => {
    collab.setTyping(false)
    return () => {
      collab.setTyping(false)
      if (typingTimer.current) window.clearTimeout(typingTimer.current)
    }
  }, [workspace])

  const onChange = (next: string) => {
    updateValue(next)
    collab.setTyping(true)
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => collab.setTyping(false), 1400)
  }

  const onTitle = (next: string) => {
    collab.setNotesTitle(workspace, next.slice(0, 80))
  }

  const share = async () => {
    const ok = await copyText(collab.shareUrl())
    notify(ok ? 'Invite link copied' : 'Could not copy link', ok ? 'Open it in another browser to collaborate live.' : collab.shareUrl(), 'notes')
  }

  const words = value.trim() ? value.trim().split(/\s+/).length : 0
  const live = snap.status === 'connected' || snap.status === 'local'

  return (
    <div className="app notes-app">
      <div className="notes-bar">
        <input
          className="notes-title-input"
          value={title}
          onChange={(event) => onTitle(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          aria-label="Note title"
          spellCheck={false}
        />

        <div className="notes-presence">
          {here.slice(0, 4).map((person) => (
            <Avatar key={person.id} name={person.name} color={person.color} size={22} />
          ))}
          {here.length === 0 ? (
            <span className="notes-presence-label">
              <Users size={13} /> Just you
            </span>
          ) : null}
        </div>

        <div className="segmented" role="group" aria-label="Notes mode">
          <button className={mode === 'write' ? 'is-active' : ''} onClick={() => setMode('write')} aria-label="Write">
            <PencilLine size={13} />
          </button>
          <button className={mode === 'preview' ? 'is-active' : ''} onClick={() => setMode('preview')} aria-label="Preview">
            <Eye size={13} />
          </button>
        </div>
        <button className="tb-btn" onClick={() => void share()} aria-label="Copy invite link" title="Copy invite link">
          <Share2 size={14} />
        </button>
      </div>

      <div className="notes-body">
        {mode === 'preview' ? (
          <div className="notes-preview">
            <Markdown text={value} />
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            className="notes-textarea"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={`A shared note for workspace ${workspace}.\n\nEverything here syncs live with everyone who opens Disrupt OS. Try opening this workspace in a second tab.`}
            spellCheck={false}
            aria-label="Shared note"
          />
        )}
      </div>

      <div className="notes-foot">
        <span className={`notes-live ${live ? 'is-live' : ''}`}>
          <span className="dot" />
          {snap.status === 'connected' ? 'Live over WebSocket' : snap.status === 'local' ? 'Live on this device' : 'Reconnecting…'}
        </span>
        <span>·</span>
        <span>{others.length + 1} connected</span>
        <span className="status-spacer" />
        {typing.length > 0 ? (
          <span className="typing-pill">
            {typing.map((person) => person.name).join(', ')} {typing.length === 1 ? 'is' : 'are'} typing…
          </span>
        ) : (
          <span className="notes-save-state">
            <Check size={11} /> Synced to Yjs
          </span>
        )}
        <span>·</span>
        <span>{words} words</span>
      </div>
    </div>
  )
}
