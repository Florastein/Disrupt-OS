import type { FsNode } from './types'

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Math.random().toString(36).slice(2)}-${Date.now()}`

export const HOME = '/home/lumen'
export const TRASH = '/home/lumen/.Trash'

export function createDir(name: string, children: Record<string, FsNode> = {}, mode = 'drwxr-xr-x'): FsNode {
  const t = Date.now()
  return { id: uid(), name, type: 'dir', children, created: t, modified: t, mode }
}

export function createFile(
  name: string,
  content = '',
  mime = 'text/plain',
  mode = '-rw-r--r--',
): FsNode {
  const t = Date.now()
  return { id: uid(), name, type: 'file', content, mime, created: t, modified: t, mode }
}

export function splitPath(path: string): string[] {
  return path.split('/').filter(Boolean)
}

export function joinPath(...parts: string[]): string {
  const joined = parts.filter(Boolean).join('/')
  return normalizeAbsolute(joined)
}

function normalizeAbsolute(path: string): string {
  const absolute = path.startsWith('/') ? path : `/${path}`
  const out: string[] = []
  for (const part of splitPath(absolute)) {
    if (part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return `/${out.join('/')}`.replace(/\/+$/, '') || '/'
}

export function resolvePath(cwd: string, input: string, home = HOME): string {
  let target = input.trim()
  if (!target) return cwd
  if (target === '~') return home
  if (target.startsWith('~/')) target = `${home}/${target.slice(2)}`
  if (target.startsWith('~')) target = `${home}/${target.slice(1)}`
  if (!target.startsWith('/')) target = `${cwd}/${target}`
  return normalizeAbsolute(target)
}

export function getNode(root: FsNode, path: string): FsNode | null {
  if (path === '/' || path === '') return root
  let current: FsNode = root
  for (const part of splitPath(path)) {
    if (current.type !== 'dir' || !current.children) return null
    const next = current.children[part]
    if (!next) return null
    current = next
  }
  return current
}

export function getParent(root: FsNode, path: string): { parent: FsNode; name: string } | null {
  const parts = splitPath(path)
  if (parts.length === 0) return null
  const name = parts[parts.length - 1]
  const parentPath = '/' + parts.slice(0, -1).join('/')
  const parent = getNode(root, parentPath)
  if (!parent || parent.type !== 'dir') return null
  return { parent, name }
}

export function listNodes(root: FsNode, path: string, showHidden = true): FsNode[] {
  const node = getNode(root, path)
  if (!node || node.type !== 'dir' || !node.children) return []
  return Object.values(node.children)
    .filter((n) => showHidden || !n.name.startsWith('.'))
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
      return a.name.localeCompare(b.name)
    })
}

export function ensureDir(root: FsNode, path: string): FsNode {
  const clone = structuredClone(root)
  let current = clone
  for (const part of splitPath(path)) {
    if (!current.children) current.children = {}
    const existing = current.children[part]
    if (!existing) {
      const dir = createDir(part)
      current.children[part] = dir
      current = dir
    } else if (existing.type === 'dir') {
      current = existing
    } else {
      throw new Error(`Not a directory: ${part}`)
    }
  }
  return clone
}

export function writeFile(root: FsNode, path: string, content: string, mime?: string): FsNode {
  const parentPath = dirname(path)
  const name = basename(path)
  if (!name) throw new Error('Invalid path')
  const withParent = ensureDir(root, parentPath)
  const parent = getNode(withParent, parentPath)
  if (!parent || parent.type !== 'dir') throw new Error('Invalid parent')
  if (!parent.children) parent.children = {}
  const existing = parent.children[name]
  const now = Date.now()
  if (existing && existing.type === 'dir') throw new Error('Is a directory')
  parent.children[name] = existing
    ? { ...existing, content, mime: mime ?? existing.mime, modified: now }
    : createFile(name, content, mime ?? 'text/plain')
  parent.modified = now
  return withParent
}

export function mkdir(root: FsNode, path: string): FsNode {
  return ensureDir(root, path)
}

export function removePath(root: FsNode, path: string): FsNode {
  const parentInfo = getParent(root, path)
  if (!parentInfo) return root
  const { parent } = parentInfo
  if (!parent.children || !parent.children[parentInfo.name]) return root
  const clone = structuredClone(root)
  const cloneParent = getNode(clone, path.slice(0, path.length - parentInfo.name.length)) ?? clone
  if (cloneParent.children) {
    delete cloneParent.children[parentInfo.name]
    cloneParent.modified = Date.now()
  }
  return clone
}

export function renamePath(root: FsNode, from: string, to: string): FsNode {
  if (from === to) return root
  const clone = structuredClone(root)
  const node = getNode(clone, from)
  if (!node) throw new Error(`No such file: ${from}`)
  const sourceParentInfo = getParent(clone, from)
  if (!sourceParentInfo || !sourceParentInfo.parent.children) throw new Error('Cannot move root')
  delete sourceParentInfo.parent.children[sourceParentInfo.name]

  const targetParentPath = dirname(to)
  const targetName = basename(to)
  const targetParent = getNode(clone, targetParentPath)
  if (!targetParent || targetParent.type !== 'dir') throw new Error(`No such directory: ${targetParentPath}`)
  if (!targetParent.children) targetParent.children = {}
  if (targetParent.children[targetName]) throw new Error(`File exists: ${to}`)
  node.name = targetName
  node.modified = Date.now()
  targetParent.children[targetName] = node
  targetParent.modified = Date.now()
  return clone
}

export function copyPath(root: FsNode, from: string, to: string): FsNode {
  const node = getNode(root, from)
  if (!node) throw new Error(`No such file: ${from}`)
  const copy = structuredClone(node)
  reid(copy)
  copy.name = basename(to)
  copy.created = Date.now()
  copy.modified = Date.now()
  const clone = ensureDir(root, dirname(to))
  const parent = getNode(clone, dirname(to))
  if (!parent || parent.type !== 'dir') throw new Error('Invalid target')
  if (!parent.children) parent.children = {}
  if (parent.children[copy.name]) throw new Error(`File exists: ${to}`)
  parent.children[copy.name] = copy
  parent.modified = Date.now()
  return clone
}

function reid(node: FsNode) {
  node.id = uid()
  if (node.children) for (const child of Object.values(node.children)) reid(child)
}

export function basename(path: string): string {
  const parts = splitPath(path)
  return parts[parts.length - 1] ?? ''
}

export function dirname(path: string): string {
  const parts = splitPath(path)
  parts.pop()
  return '/' + parts.join('/')
}

export function walk(root: FsNode, path: string, visit: (node: FsNode, nodePath: string) => void) {
  const node = getNode(root, path)
  if (!node) return
  visit(node, path)
  if (node.type === 'dir' && node.children) {
    for (const child of Object.values(node.children)) {
      walk(root, `${path === '/' ? '' : path}/${child.name}`, visit)
    }
  }
}

export function nodeSize(node: FsNode): number {
  if (node.type === 'file') return new Blob([node.content ?? '']).size
  if (!node.children) return 0
  return Object.values(node.children).reduce((sum, child) => sum + nodeSize(child), 0)
}

export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes
  let i = -1
  do {
    value /= 1024
    i++
  } while (value >= 1024 && i < units.length - 1)
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`
}

export function uniqueName(parent: FsNode, desired: string): string {
  const existing = parent.children ?? {}
  if (!existing[desired]) return desired
  const dot = desired.lastIndexOf('.')
  const stem = dot > 0 ? desired.slice(0, dot) : desired
  const ext = dot > 0 ? desired.slice(dot) : ''
  let i = 2
  while (existing[`${stem} ${i}${ext}`]) i++
  return `${stem} ${i}${ext}`
}

export function mimeForName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    md: 'text/markdown',
    txt: 'text/plain',
    json: 'application/json',
    js: 'text/javascript',
    ts: 'text/typescript',
    tsx: 'text/typescript',
    css: 'text/css',
    html: 'text/html',
    sh: 'text/x-shellscript',
    svg: 'image/svg+xml',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    log: 'text/plain',
    conf: 'text/plain',
  }
  return map[ext] ?? 'text/plain'
}

export function isImage(node: FsNode | null): boolean {
  return !!node && node.type === 'file' && (node.mime?.startsWith('image/') ?? false)
}

export function isText(node: FsNode | null): boolean {
  if (!node || node.type !== 'file') return false
  const mime = node.mime ?? mimeForName(node.name)
  return mime.startsWith('text/') || mime === 'application/json'
}

export function matchGlob(pattern: string, value: string): boolean {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`).test(value)
}

export function globPaths(root: FsNode, cwd: string, pattern: string): string[] {
  const base = pattern.startsWith('/') ? '/' : cwd
  const expanded = resolvePath(cwd, pattern)
  const results: string[] = []
  walk(root, base, (node, nodePath) => {
    if (node === root) return
    if (matchGlob(expanded, nodePath)) results.push(nodePath)
    else if (matchGlob(expanded, node.name)) results.push(nodePath)
  })
  return results.sort()
}

export function svgDataUrl(content: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(content)}`
}
