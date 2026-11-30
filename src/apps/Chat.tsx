import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { MessagesSquare, Send, Share2, Sparkles } from 'lucide-react'
import { useChat, useCollab } from '../system/hooks'
import { collab } from '../system/collab'
import { useOS } from '../system/store'
import { Avatar } from '../components/ui'
import { copyText, useWindowTitle } from './shared'

const SUGGESTIONS = ['Say hello to the room', 'What are you building today?', 'Open Shared Notes and start a doc together']

export function ChatApp({ windowId, workspace }: { windowId: string; workspace: number }) {
  const settings = useOS((s) => s.settings)
  const notify = useOS((s) => s.notify)
  const messages = useChat(workspace)
  const snap = useCollab()
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const typingTimer = useRef<number | null>(null)

  useWindowTitle(windowId, `Workspace Chat · ws${workspace}`)

  const here = snap.collaborators.filter((person) => person.workspace === workspace)
  const typing = snap.collaborators.filter(
    (person) => person.typing && person.workspace === workspace && person.id !== snap.selfId,
  )
  const online = snap.collaborators.length

  useEffect(() => {
    const node = listRef.current
    if (!node) return
    node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

  useEffect(
    () => () => {
      collab.setTyping(false)
      if (typingTimer.current) window.clearTimeout(typingTimer.current)
    },
    [],
  )

  const send = () => {
    const text = draft.trim()
    if (!text) return
    collab.sendChat(workspace, {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: settings.displayName,
      color: settings.userColor,
      text: text.slice(0, 2000),
      at: Date.now(),
    })
    setDraft('')
    collab.setTyping(false)
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send()
    }
  }

  const onDraft = (value: string) => {
    setDraft(value)
    collab.setTyping(Boolean(value.trim()))
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => collab.setTyping(false), 1400)
  }

  const share = async () => {
    const ok = await copyText(collab.shareUrl())
    notify(ok ? 'Invite link copied' : 'Could not copy link', ok ? 'Open it in another tab or browser to see live chat.' : collab.shareUrl(), 'chat')
  }

  return (
    <div className="app chat-app">
      <div className="chat-head">
        <div className="chat-head-icon">
          <MessagesSquare size={18} />
        </div>
        <div>
          <div className="chat-channel">Workspace {workspace}</div>
          <div className="chat-sub">
            {online} {online === 1 ? 'person' : 'people'} online · shared room
          </div>
        </div>
        <div className="chat-head-spacer" />
        <div className="notes-presence">
          {here.slice(0, 4).map((person) => (
            <Avatar key={person.id} name={person.name} color={person.color} size={24} />
          ))}
        </div>
        <button className="tb-btn" onClick={() => void share()} aria-label="Copy invite link" title="Copy invite link">
          <Share2 size={14} />
        </button>
      </div>

      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-head-icon" style={{ width: 46, height: 46, borderRadius: 14 }}>
              <Sparkles size={22} />
            </div>
            <h4>Start the conversation</h4>
            <p>Messages sync to everyone connected to workspace {workspace}. Open a second browser tab to test it.</p>
            <div className="chat-suggestions">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  className="chat-suggestion"
                  onClick={() => {
                    setDraft(suggestion)
                    requestAnimationFrame(() => inputRef.current?.focus())
                  }}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.slice(-200).map((message) => {
            const own = message.author === settings.displayName
            const time = new Date(message.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
            return (
              <div key={message.id} className={`msg ${own ? 'msg--own' : ''}`}>
                <Avatar name={message.author} color={message.color} size={28} />
                <div className="msg-content">
                  <div className="msg-meta">
                    <span className="msg-author">{own ? 'You' : message.author}</span>
                    <span>·</span>
                    <span>{time}</span>
                  </div>
                  <div className="msg-bubble">{message.text}</div>
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className="chat-typing">
        {typing.length > 0 ? (
          <span className="typing-pill">
            {typing.map((person) => person.name).join(', ')} {typing.length === 1 ? 'is' : 'are'} typing…
          </span>
        ) : null}
      </div>

      <div className="chat-compose">
        <textarea
          ref={inputRef}
          className="chat-input"
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`Message workspace ${workspace}…`}
          rows={2}
          maxLength={2000}
          aria-label="Chat message"
        />
        <button className="chat-send" onClick={send} disabled={!draft.trim()} aria-label="Send message">
          <Send size={16} />
        </button>
      </div>
    </div>
  )
}
