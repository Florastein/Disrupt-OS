import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { File, FileCode2, FileText, Image as ImageIcon, type LucideIcon } from 'lucide-react'
import type { FsNode, WindowState } from '../system/types'
import { isImage, isText } from '../system/fs'
import { useOS } from '../system/store'
import { VellumFolderIcon } from '../components/VellumFolderIcon'

export function useWindowTitle(windowId: string, title: string) {
  const setWindowTitle = useOS((s) => s.setWindowTitle)
  useEffect(() => {
    setWindowTitle(windowId, title)
  }, [windowId, title, setWindowTitle])
}

function nodeIcon(node: FsNode): LucideIcon {
  if (isImage(node)) return ImageIcon
  if (node.mime?.includes('json') || node.mime?.includes('javascript') || node.name.match(/\.(ts|tsx|js|jsx|css|html|sh)$/)) return FileCode2
  if (isText(node)) return FileText
  return File
}

export function nodeIconColor(node: FsNode): string {
  if (node.type === 'dir') return '#67b7ff'
  if (isImage(node)) return '#e39bff'
  if (node.name.match(/\.(ts|tsx|js|jsx|css|html|sh|json)$/)) return '#7dd3fc'
  if (isText(node)) return '#ffd60a'
  return 'var(--text-3)'
}

export function FileGlyph({ node, size = 16 }: { node: FsNode; size?: number }) {
  if (node.type === 'dir') return <VellumFolderIcon size={size} />
  const Icon = nodeIcon(node)
  return <Icon size={size} style={{ color: nodeIconColor(node), flex: 'none' }} />
}

export function openNode(path: string, node: FsNode) {
  const store = useOS.getState()
  if (node.type === 'dir') {
    store.openApp('files', { path, initialPath: path })
    return
  }
  if (isImage(node)) {
    store.openApp('preview', { path })
    return
  }
  if (isText(node)) {
    store.openApp('editor', { path })
    return
  }
  store.notify('No app can open this file', `${node.name} · ${node.mime ?? 'unknown type'}`, 'files')
}

export function fileInfo(node: FsNode): string {
  if (node.type === 'dir') return `${Object.keys(node.children ?? {}).length} items`
  const bytes = node.content?.length ?? 0
  if (node.mime?.startsWith('image/')) return 'Image'
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon | 'vellum'
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty-state">
      {Icon === 'vellum' ? <VellumFolderIcon size={34} className="empty-state-vellum-icon" /> : <Icon size={30} strokeWidth={1.4} />}
      <h4>{title}</h4>
      {children ? <p>{children}</p> : null}
    </div>
  )
}

export function appName(window: WindowState): string {
  if (window.appId === 'editor') return 'Text Editor'
  if (window.appId === 'preview') return 'Preview'
  return window.title
}
