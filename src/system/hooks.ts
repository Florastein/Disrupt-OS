import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { collab } from './collab'
import type { ChatMessage, NoteEdit } from './types'

export function useCollab() {
  return useSyncExternalStore(collab.subscribe, collab.getSnapshot, collab.getSnapshot)
}

export function useSharedNotes(workspace: number) {
  const [value, setValue] = useState(() => collab.notes(workspace).toString())
  useEffect(() => {
    const text = collab.notes(workspace)
    setValue(text.toString())
    const observer = () => setValue(text.toString())
    text.observe(observer)
    return () => text.unobserve(observer)
  }, [workspace])
  const update = useCallback(
    (next: string) => {
      collab.replaceText(workspace, next)
    },
    [workspace],
  )
  return [value, update] as const
}

export function useNotesTitle(workspace: number) {
  const [title, setTitle] = useState(() => collab.notesTitle(workspace))
  useEffect(() => {
    const meta = collab.doc.getMap('meta')
    const observer = () => setTitle(collab.notesTitle(workspace))
    setTitle(collab.notesTitle(workspace))
    meta.observe(observer)
    return () => meta.unobserve(observer)
  }, [workspace])
  return title
}

export function useChat(workspace: number) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => collab.chat(workspace).toArray())
  useEffect(() => {
    const array = collab.chat(workspace)
    setMessages(array.toArray())
    const observer = () => setMessages(array.toArray())
    array.observe(observer)
    return () => array.unobserve(observer)
  }, [workspace])
  return messages
}

export function useNoteEdits(workspace: number) {
  const [edits, setEdits] = useState<NoteEdit[]>(() => collab.notesEdits(workspace).toArray())
  useEffect(() => {
    const array = collab.notesEdits(workspace)
    setEdits(array.toArray())
    const observer = () => setEdits(array.toArray())
    array.observe(observer)
    return () => array.unobserve(observer)
  }, [workspace])
  return edits
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(query).matches))
  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = () => setMatches(mql.matches)
    mql.addEventListener('change', onChange)
    onChange()
    return () => mql.removeEventListener('change', onChange)
  }, [query])
  return matches
}

export function useSystemStats(active: boolean) {
  const [stats, setStats] = useState(() => ({ cpu: 18, mem: 42, net: 3.2 }))
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => {
      setStats((prev) => {
        const drift = (value: number, min: number, max: number, step: number) =>
          Math.min(max, Math.max(min, value + (Math.random() - 0.5) * step))
        return {
          cpu: drift(prev.cpu, 6, 72, 14),
          mem: drift(prev.mem, 34, 68, 5),
          net: drift(prev.net, 0.4, 18, 3),
        }
      })
    }, 2200)
    return () => window.clearInterval(id)
  }, [active])
  return stats
}
