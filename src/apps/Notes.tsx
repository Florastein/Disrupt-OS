import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Eye, History, PencilLine, Share2, Users } from 'lucide-react'
import { useSharedNotes, useNotesTitle, useCollab, useNoteEdits, useNow } from '../system/hooks'
import { collab } from '../system/collab'
import { useOS } from '../system/store'
import type { NoteEdit } from '../system/types'
import { useWindowTitle, copyText } from './shared'
import { Markdown } from './Editor'
import { Avatar } from '../components/ui'

function diffText(prev: string, next: string) {
  let start = 0
  while (start < prev.length && start < next.length && prev[start] === next[start]) start++
  let endPrev = prev.length
  let endNext = next.length
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev--
    endNext--
  }
  return { removed: prev.slice(start, endPrev), added: next.slice(start, endNext), index: start }
}

function relativeTime(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000))
  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return new Date(at).toLocaleDateString()
}

function previewText(text: string, max = 140): string {
  const flat = text.replace(/\n/g, '⏎')
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

function EditRow({ edit, now }: { edit: NoteEdit; now: number }) {
  return (
    <div className="notes-edit">
      <div className="notes-edit-head">
        <Avatar name={edit.author} color={edit.color} size={18} />
        <span className="notes-edit-author">{edit.author}</span>
        <span className="notes-edit-time">{relativeTime(edit.at, now)}</span>
      </div>
      <div className="notes-edit-meta">line {edit.line}</div>
      {edit.added ? <div className="notes-edit-diff notes-edit-diff--add">+ {previewText(edit.added)}</div> : null}
      {edit.removed ? <div className="notes-edit-diff notes-edit-diff--remove">− {previewText(edit.removed)}</div> : null}
    </div>
  )
}

export function NotesApp({ windowId, workspace }: { windowId: string; workspace: number }) {
  const notify = useOS((s) => s.notify)
  const settings = useOS((s) => s.settings)
  const [value, updateValue] = useSharedNotes(workspace)
  const title = useNotesTitle(workspace)
  const edits = useNoteEdits(workspace)
  const snap = useCollab()
  const now = useNow(10_000)
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const [showActivity, setShowActivity] = useState(true)
  const typingTimer = useRef<number | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const mirrorRef = useRef<HTMLDivElement>(null)
  const [lineTops, setLineTops] = useState<number[]>([0])
  const [scrollTop, setScrollTop] = useState(0)
  const [editorWidth, setEditorWidth] = useState(0)

  const lines = useMemo(() => value.split('\n'), [value])

  const lastValueRef = useRef(value)
  const pendingEditRef = useRef<{ added: string[]; removed: string[]; line: number } | null>(null)
  const flushTimerRef = useRef<number | null>(null)
  const identityRef = useRef({ name: settings.displayName, color: settings.userColor })
  identityRef.current = { name: settings.displayName, color: settings.userColor }

  useWindowTitle(windowId, title)

  const here = snap.collaborators.filter((person) => person.workspace === workspace)
  const typing = here.filter((person) => person.typing && person.id !== snap.selfId)
  const others = snap.collaborators.filter((person) => person.id !== snap.selfId)

  const flushPending = useCallback(() => {
    if (flushTimerRef.current) {
      window.clearTimeout(flushTimerRef.current)
      flushTimerRef.current = null
    }
    const pending = pendingEditRef.current
    pendingEditRef.current = null
    if (!pending) return
    const added = pending.added.join('')
    const removed = pending.removed.join('')
    if (!added && !removed) return
    collab.recordNoteEdit(workspace, {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      author: identityRef.current.name,
      color: identityRef.current.color,
      clientId: collab.getSnapshot().selfId,
      at: Date.now(),
      line: pending.line,
      added: added.slice(0, 800),
      removed: removed.slice(0, 800),
    })
  }, [workspace])

  useEffect(() => {
    lastValueRef.current = value
  }, [value])

  useEffect(() => {
    collab.setTyping(false)
    return () => {
      flushPending()
      collab.setTyping(false)
      if (typingTimer.current) window.clearTimeout(typingTimer.current)
    }
  }, [workspace, flushPending])

  useEffect(() => {
    if (mode !== 'write') return
    const textarea = textareaRef.current
    if (!textarea) return
    const update = () => setEditorWidth(textarea.clientWidth)
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(textarea)
    return () => observer.disconnect()
  }, [mode])

  useLayoutEffect(() => {
    if (mode !== 'write') return
    const mirror = mirrorRef.current
    if (!mirror) return
    const tops: number[] = []
    for (const node of mirror.querySelectorAll<HTMLElement>('.notes-mirror-line')) {
      tops.push(node.offsetTop)
    }
    setLineTops(tops)
  }, [value, mode, editorWidth])

  const scheduleFlush = () => {
    if (flushTimerRef.current) window.clearTimeout(flushTimerRef.current)
    flushTimerRef.current = window.setTimeout(() => {
      flushTimerRef.current = null
      flushPending()
    }, 900)
  }

  const onChange = (next: string) => {
    const prev = lastValueRef.current
    const diff = diffText(prev, next)
    if (diff.added || diff.removed) {
      const line = prev.slice(0, diff.index).split('\n').length
      const pending = pendingEditRef.current ?? { added: [], removed: [], line }
      pending.line = Math.min(pending.line, line)
      if (diff.added) pending.added.push(diff.added)
      if (diff.removed) pending.removed.push(diff.removed)
      pendingEditRef.current = pending
      scheduleFlush()
    }
    lastValueRef.current = next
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
        <button
          className={`tb-btn ${showActivity ? 'is-active' : ''}`}
          onClick={() => setShowActivity((open) => !open)}
          aria-label="Toggle edit activity"
          aria-pressed={showActivity}
          title="Edit activity"
        >
          <History size={14} />
        </button>
        <button className="tb-btn" onClick={() => void share()} aria-label="Copy invite link" title="Copy invite link">
          <Share2 size={14} />
        </button>
      </div>

      <div className="notes-body">
        <div className="notes-main">
          {mode === 'preview' ? (
            <div className="notes-preview">
              <Markdown text={value} />
            </div>
          ) : (
            <div className="notes-editor">
              <div className="notes-gutter" aria-hidden="true">
                <div className="notes-gutter-inner" style={{ transform: `translateY(${-scrollTop}px)` }}>
                  {lineTops.map((top, index) => (
                    <div key={index} className="notes-gutter-line" style={{ top }}>
                      {index + 1}
                    </div>
                  ))}
                </div>
              </div>
              <div
                className="notes-mirror"
                ref={mirrorRef}
                aria-hidden="true"
                style={{ width: editorWidth ? `${editorWidth}px` : '100%' }}
              >
                {lines.map((line, index) => (
                  <div key={index} className="notes-mirror-line">
                    {line.length ? line : '\u200b'}
                  </div>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                className="notes-textarea"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
                placeholder={`A shared note for workspace ${workspace}.\n\nEverything here syncs live with everyone who opens Disrupt OS. Try opening this workspace in a second tab.`}
                spellCheck={false}
                aria-label="Shared note"
              />
            </div>
          )}
        </div>

        {showActivity ? (
          <aside className="notes-activity" aria-label="Edit activity">
            <div className="notes-activity-head">
              <span>Edit activity</span>
              <span className="notes-activity-count">{edits.length}</span>
            </div>
            <div className="notes-activity-list">
              {edits.length === 0 ? (
                <p className="notes-activity-empty">No edits yet. Start typing to track who changed what.</p>
              ) : (
                [...edits].reverse().map((edit) => <EditRow key={edit.id} edit={edit} now={now.getTime()} />)
              )}
            </div>
          </aside>
        ) : null}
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
