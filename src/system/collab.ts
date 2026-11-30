import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { IndexeddbPersistence } from 'y-indexeddb'
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from 'y-protocols/awareness'
import type { ChatMessage, Collaborator, NoteEdit } from './types'

export type CollabStatus = 'connecting' | 'connected' | 'local' | 'offline'

export interface CollabSnapshot {
  status: CollabStatus
  collaborators: Collaborator[]
  selfId: number
  serverUrl: string
  localPeers: number
  indexReady: boolean
}

interface Profile {
  name: string
  color: string
  workspace: number
  app: string
  typing?: boolean
  joinedAt?: number
}

function createRoomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`
}

let migrateLegacyRoom = false

function resolveRoomId(): string {
  if (typeof window === 'undefined') return 'local'
  try {
    const fragment = new URLSearchParams(window.location.hash.slice(1)).get('room')
    if (fragment && /^[a-zA-Z0-9-]{16,80}$/.test(fragment)) {
      localStorage.setItem('lumen-room-id', fragment)
      return fragment
    }
    const stored = localStorage.getItem('lumen-room-id')
    if (stored && /^[a-zA-Z0-9-]{16,80}$/.test(stored)) return stored
    const created = createRoomId()
    migrateLegacyRoom = true
    localStorage.setItem('lumen-room-id', created)
    return created
  } catch {
    return createRoomId()
  }
}

const ROOM = resolveRoomId()
const BC_NAME = `lumen-os-broadcast-${ROOM}`

type BcMessage =
  | { kind: 'update'; update: Uint8Array }
  | { kind: 'awareness'; update: Uint8Array }
  | { kind: 'sync-request' }
  | { kind: 'sync-state'; update: Uint8Array; awareness: Uint8Array }

class CollabManager {
  readonly doc = new Y.Doc()
  readonly awareness = new Awareness(this.doc)

  private provider: WebsocketProvider | null = null
  private persistence: IndexeddbPersistence | null = null
  private bc: BroadcastChannel | null = null
  private wsStatus: 'connecting' | 'connected' | 'disconnected' = 'connecting'
  private indexReady = false
  private started = false
  private profile: Profile = { name: 'Guest', color: '#0a84ff', workspace: 1, app: 'desktop' }
  private listeners = new Set<() => void>()
  private snapshot: CollabSnapshot = {
    status: 'connecting',
    collaborators: [],
    selfId: this.awareness.clientID,
    serverUrl: this.serverUrl,
    localPeers: 0,
    indexReady: false,
  }

  get serverUrl(): string {
    if (typeof window === 'undefined') return 'ws://localhost:1234'
    let stored: string | null = null
    try {
      stored = localStorage.getItem('lumen-collab-url')
    } catch {
      // Storage may be disabled; use the current host as the default.
    }
    if (stored) return stored
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    return `${protocol}://${window.location.hostname || 'localhost'}:1234`
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }

  getSnapshot = (): CollabSnapshot => this.snapshot

  private emit() {
    const states = this.awareness.getStates()
    const collaborators: Collaborator[] = []
    for (const [id, state] of states.entries()) {
      const user = (state as { user?: Partial<Collaborator> & { joinedAt?: number } }).user
      if (!user) continue
      collaborators.push({
        id,
        name: user.name ?? 'Anonymous',
        color: user.color ?? '#0a84ff',
        workspace: user.workspace ?? 1,
        app: user.app ?? 'desktop',
        typing: Boolean(user.typing),
        joinedAt: user.joinedAt ?? 0,
      })
    }
    collaborators.sort((a, b) => a.joinedAt - b.joinedAt)
    const status: CollabStatus =
      this.wsStatus === 'connected'
        ? 'connected'
        : collaborators.length > 1
          ? 'local'
          : this.wsStatus === 'connecting'
            ? 'connecting'
            : 'offline'
    this.snapshot = {
      status,
      collaborators,
      selfId: this.awareness.clientID,
      serverUrl: this.serverUrl,
      localPeers: Math.max(0, collaborators.length - 1),
      indexReady: this.indexReady,
    }
    for (const cb of this.listeners) cb()
  }

  start(profile: Profile) {
    this.profile = { ...profile, joinedAt: profile.joinedAt ?? Date.now() }
    if (this.started) {
      this.updatePresence(profile)
      return
    }
    this.started = true

    try {
      this.bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(BC_NAME) : null
    } catch {
      this.bc = null
    }

    if (this.bc) {
      this.bc.onmessage = (event: MessageEvent<BcMessage>) => {
        const msg = event.data
        if (!msg) return
        try {
          if (msg.kind === 'update') {
            Y.applyUpdate(this.doc, new Uint8Array(msg.update), 'lumen-bc')
          } else if (msg.kind === 'awareness') {
            applyAwarenessUpdate(this.awareness, new Uint8Array(msg.update), 'lumen-bc')
          } else if (msg.kind === 'sync-request') {
            this.postSyncState()
          } else if (msg.kind === 'sync-state') {
            Y.applyUpdate(this.doc, new Uint8Array(msg.update), 'lumen-bc')
            applyAwarenessUpdate(this.awareness, new Uint8Array(msg.awareness), 'lumen-bc')
          }
        } catch (error) {
          console.warn('[collab] broadcast message failed', error)
        }
      }
      this.post({ kind: 'sync-request' })
    }

    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === 'lumen-bc') return
      this.post({ kind: 'update', update })
    })

    this.awareness.on('update', ({ added, updated }: { added: number[]; updated: number[] }, origin: unknown) => {
      const changed = [...added, ...updated]
      if (origin !== 'lumen-bc' && changed.length) {
        const update = encodeAwarenessUpdate(this.awareness, changed)
        this.post({ kind: 'awareness', update })
      }
      this.emit()
    })
    this.awareness.on('change', () => this.emit())

    try {
      this.persistence = new IndexeddbPersistence(`lumen-os-shared-${ROOM}`, this.doc)
      this.persistence.on('synced', () => {
        this.indexReady = true
        this.emit()
      })
      if (migrateLegacyRoom) {
        const legacyDoc = new Y.Doc()
        const legacyPersistence = new IndexeddbPersistence('lumen-os-shared', legacyDoc)
        legacyPersistence.on('synced', () => {
          const update = Y.encodeStateAsUpdate(legacyDoc)
          if (update.length > 2) Y.applyUpdate(this.doc, update, 'lumen-legacy-migration')
          void Promise.resolve(legacyPersistence.destroy()).then(() => legacyDoc.destroy())
        })
      }
    } catch (error) {
      console.warn('[collab] local persistence unavailable', error)
    }

    try {
      this.provider = new WebsocketProvider(this.serverUrl, ROOM, this.doc, { connect: true })
      this.provider.on('status', (event: { status: 'connecting' | 'connected' | 'disconnected' }) => {
        this.wsStatus = event.status
        this.emit()
      })
      this.provider.on('sync', (synced: boolean) => {
        if (synced) this.emit()
      })
    } catch (error) {
      console.warn('[collab] websocket provider unavailable', error)
      this.wsStatus = 'disconnected'
    }

    this.awareness.setLocalStateField('user', {
      name: profile.name,
      color: profile.color,
      workspace: profile.workspace,
      app: profile.app,
      typing: false,
      joinedAt: Date.now(),
    })
    this.emit()
  }

  private post(message: BcMessage) {
    try {
      this.bc?.postMessage(message)
    } catch {
      /* noop */
    }
  }

  private postSyncState() {
    if (!this.bc) return
    try {
      const states = Array.from(this.awareness.getStates().keys())
      const awareness = states.length
        ? encodeAwarenessUpdate(this.awareness, states)
        : new Uint8Array()
      this.post({
        kind: 'sync-state',
        update: Y.encodeStateAsUpdate(this.doc),
        awareness,
      })
    } catch {
      /* noop */
    }
  }

  updatePresence(partial: Partial<Profile> & { typing?: boolean }) {
    this.profile = { ...this.profile, ...partial }
    this.awareness.setLocalStateField('user', {
      name: this.profile.name,
      color: this.profile.color,
      workspace: this.profile.workspace,
      app: this.profile.app,
      typing: partial.typing ?? this.profile.typing ?? false,
      joinedAt: this.profile.joinedAt ?? Date.now(),
    })
  }

  setTyping(typing: boolean) {
    this.updatePresence({ typing })
  }

  notes(workspace: number): Y.Text {
    return this.doc.getText(`notes-ws-${workspace}`)
  }

  notesTitle(workspace: number): string {
    const title = this.doc.getMap('meta').get(`title-ws-${workspace}`)
    return typeof title === 'string' && title.trim() ? title : `Shared Notes — Workspace ${workspace}`
  }

  setNotesTitle(workspace: number, title: string) {
    this.doc.getMap('meta').set(`title-ws-${workspace}`, title)
  }

  replaceText(workspace: number, next: string) {
    const text = this.notes(workspace)
    const prev = text.toString()
    if (prev === next) return
    let start = 0
    while (start < prev.length && start < next.length && prev[start] === next[start]) start++
    let endPrev = prev.length
    let endNext = next.length
    while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
      endPrev--
      endNext--
    }
    this.doc.transact(() => {
      if (endPrev > start) text.delete(start, endPrev - start)
      if (endNext > start) text.insert(start, next.slice(start, endNext))
    })
  }

  notesEdits(workspace: number): Y.Array<NoteEdit> {
    return this.doc.getArray<NoteEdit>(`notes-edits-ws-${workspace}`)
  }

  recordNoteEdit(workspace: number, edit: NoteEdit) {
    const edits = this.notesEdits(workspace)
    edits.push([edit])
    const max = 120
    if (edits.length > max) edits.delete(0, edits.length - max)
  }

  chat(workspace: number): Y.Array<ChatMessage> {
    return this.doc.getArray<ChatMessage>(`chat-ws-${workspace}`)
  }

  sendChat(workspace: number, message: ChatMessage) {
    this.chat(workspace).push([message])
  }

  self(): Collaborator | null {
    return this.snapshot.collaborators.find((c) => c.id === this.snapshot.selfId) ?? null
  }

  others(): Collaborator[] {
    return this.snapshot.collaborators.filter((c) => c.id !== this.snapshot.selfId)
  }

  onlineCount(): number {
    return this.snapshot.collaborators.length
  }

  shareUrl(): string {
    if (typeof window === 'undefined') return ''
    const url = new URL(window.location.href)
    url.hash = new URLSearchParams({ room: ROOM }).toString()
    return url.href
  }
}

export const collab = new CollabManager()
