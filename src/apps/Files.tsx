import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ClipboardCopy,
  Download,
  FilePlus2,
  Home,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  List,
  PencilLine,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import type { FsNode } from '../system/types'
import {
  HOME,
  TRASH,
  getNode,
  humanSize,
  joinPath,
  listNodes,
  mkdir,
  nodeSize,
  renamePath,
  svgDataUrl,
  uniqueName,
  writeFile,
} from '../system/fs'
import { useOS } from '../system/store'
import { VellumFolderIcon } from '../components/VellumFolderIcon'
import { useWindowTitle, copyText, EmptyState, FileGlyph, fileInfo, openNode } from './shared'

type SortKey = 'name' | 'kind' | 'modified'
type ViewMode = 'grid' | 'list'

interface CtxState {
  x: number
  y: number
  path: string
  node: FsNode
}

const QUOTA = 512 * 1024 * 1024

function kindLabel(node: FsNode): string {
  if (node.type === 'dir') return 'Folder'
  const mime = node.mime ?? ''
  if (mime.includes('markdown')) return 'Markdown'
  if (mime.includes('json')) return 'JSON'
  if (mime.startsWith('image/')) return 'Image'
  if (mime.startsWith('text/')) return 'Text'
  return mime.split('/').pop() || 'File'
}

function formatDate(time: number): string {
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function FilesApp({
  windowId,
  workspace,
  initialPath,
}: {
  windowId: string
  workspace: number
  initialPath?: string
}) {
  const root = useOS((s) => s.filesystems[workspace])
  const storedCwd = useOS((s) => s.cwd[workspace])
  const updateFs = useOS((s) => s.updateFs)
  const notify = useOS((s) => s.notify)
  const prompt = useOS((s) => s.prompt)
  const confirm = useOS((s) => s.confirm)
  const trashNode = useOS((s) => s.trashNode)
  const confirmDestructive = useOS((s) => s.settings.confirmDestructive)

  const startPath = initialPath && getNode(root, initialPath)?.type === 'dir' ? initialPath : storedCwd || HOME
  const [path, setPath] = useState(startPath)
  const [history, setHistory] = useState<string[]>([startPath])
  const [histIndex, setHistIndex] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [view, setView] = useState<ViewMode>('grid')
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [sortAsc, setSortAsc] = useState(true)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [ctx, setCtx] = useState<CtxState | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const searchToggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus()
  }, [searchOpen])

  const node = getNode(root, path)
  const items = useMemo(() => {
    const all = node ? listNodes(root, path, true) : []
    const needle = search.trim().toLowerCase()
    const filtered = needle ? all.filter((item) => item.name.toLowerCase().includes(needle)) : all
    return [...filtered].sort((a, b) => {
      let result = 0
      if (sortKey === 'name') result = a.name.localeCompare(b.name, undefined, { numeric: true })
      else if (sortKey === 'kind') result = kindLabel(a).localeCompare(kindLabel(b)) || a.name.localeCompare(b.name)
      else result = a.modified - b.modified
      return sortAsc ? result : -result
    })
  }, [root, path, node, search, sortKey, sortAsc])

  const selectedNode = selected ? getNode(root, selected) : null
  const displayName = path === HOME ? 'Home' : node?.name || 'Files'
  useWindowTitle(windowId, displayName)

  useEffect(() => {
    setPath((current) => {
      const candidate = getNode(root, current)
      return candidate && candidate.type === 'dir' ? current : HOME
    })
    setSelected(null)
  }, [root])

  useEffect(() => {
    if (!initialPath) return
    const candidate = getNode(root, initialPath)
    if (candidate?.type === 'dir' && candidate) {
      setPath(initialPath)
      setHistory([initialPath])
      setHistIndex(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath])

  useEffect(() => {
    if (!ctx) return
    const close = () => setCtx(null)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [ctx])

  const navigate = (next: string) => {
    if (next === path) return
    const target = getNode(root, next)
    if (!target || target.type !== 'dir') return
    const nextHistory = [...history.slice(0, histIndex + 1), next]
    setHistory(nextHistory)
    setHistIndex(nextHistory.length - 1)
    setPath(next)
    setSelected(null)
    setSearch('')
    setCtx(null)
  }

  const goBack = () => {
    if (histIndex <= 0) return
    const next = history[histIndex - 1]
    setHistIndex(histIndex - 1)
    setPath(next)
    setSelected(null)
  }

  const goForward = () => {
    if (histIndex >= history.length - 1) return
    const next = history[histIndex + 1]
    setHistIndex(histIndex + 1)
    setPath(next)
    setSelected(null)
  }

  const newFolder = async () => {
    const name = await prompt({
      title: 'New Folder',
      body: `Create an item inside ${path}`,
      placeholder: 'Untitled folder',
      initialValue: 'New Folder',
      confirmLabel: 'Create',
    })
    if (!name?.trim()) return
    const target = joinPath(path, name.trim())
    if (getNode(root, target)) {
      notify('Item already exists', name.trim())
      return
    }
    try {
      updateFs(workspace, (fsRoot) => mkdir(fsRoot, target))
      notify('Folder created', target, 'files')
    } catch (error) {
      notify('Could not create folder', error instanceof Error ? error.message : String(error), 'files')
    }
  }

  const newFile = async () => {
    const name = await prompt({
      title: 'New File',
      body: `Create a text file inside ${path}`,
      placeholder: 'untitled.txt',
      initialValue: 'untitled.txt',
      confirmLabel: 'Create',
    })
    if (!name?.trim()) return
    const target = joinPath(path, name.trim())
    if (getNode(root, target)) {
      notify('Item already exists', name.trim())
      return
    }
    try {
      updateFs(workspace, (fsRoot) => writeFile(fsRoot, target, ''))
      useOS.getState().openApp('editor', { path: target })
    } catch (error) {
      notify('Could not create file', error instanceof Error ? error.message : String(error), 'files')
    }
  }

  const removeSelected = async () => {
    if (!selected || !selectedNode) return
    if (confirmDestructive) {
      const isDir = selectedNode.type === 'dir'
      const ok = await confirm({
        title: isDir ? 'Move folder to Trash?' : 'Move file to Trash?',
        body: `${selectedNode.name} can be restored from Trash later.`,
        confirmLabel: 'Move to Trash',
        destructive: true,
      })
      if (!ok) return
    }
    trashNode(workspace, selected)
    setSelected(null)
    setCtx(null)
  }

  const restoreSelected = () => {
    if (!selected || !selectedNode) return
    const desired = joinPath(HOME, uniqueName(getNode(root, HOME) ?? root, selectedNode.name))
    try {
      updateFs(workspace, (fsRoot) => renamePath(fsRoot, selected, desired))
      setSelected(null)
      notify('Restored from Trash', desired, 'files')
    } catch (error) {
      notify('Restore failed', error instanceof Error ? error.message : String(error), 'files')
    }
  }

  const emptyTrash = async () => {
    const ok = await confirm({
      title: 'Empty Trash?',
      body: 'This permanently deletes everything in this workspace trash.',
      confirmLabel: 'Empty Trash',
      destructive: true,
    })
    if (!ok) return
    const trash = getNode(root, TRASH)
    if (!trash?.children) return
    const keys = Object.keys(trash.children)
    const store = useOS.getState()
    for (const name of keys) store.deleteNode(workspace, joinPath(TRASH, name))
    setSelected(null)
    notify('Trash emptied', `${keys.length} item${keys.length === 1 ? '' : 's'} removed`, 'files')
  }

  const renameSelected = async () => {
    if (!selected || !selectedNode) return
    const nextName = await prompt({
      title: 'Rename',
      body: selected,
      initialValue: selectedNode.name,
      confirmLabel: 'Rename',
    })
    if (!nextName?.trim() || nextName.trim() === selectedNode.name) return
    const target = joinPath(path, nextName.trim())
    if (getNode(root, target)) {
      notify('Name already in use', nextName.trim())
      return
    }
    try {
      updateFs(workspace, (fsRoot) => renamePath(fsRoot, selected, target))
      setSelected(target)
      setCtx(null)
    } catch (error) {
      notify('Rename failed', error instanceof Error ? error.message : String(error), 'files')
    }
  }

  const activate = (item: FsNode) => {
    const target = joinPath(path, item.name)
    if (item.type === 'dir') navigate(target)
    else openNode(target, item)
  }

  const sortBy = (key: SortKey) => {
    if (sortKey === key) setSortAsc((value) => !value)
    else {
      setSortKey(key)
      setSortAsc(true)
    }
  }

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      if (items[0]) setSelected(joinPath(path, items[0].name))
      return
    }
    if (event.key === 'Delete' || (event.metaKey && event.key === 'Backspace')) {
      event.preventDefault()
      void removeSelected()
    }
    if (event.key === 'Enter' && selectedNode) {
      event.preventDefault()
      activate(selectedNode)
    }
    if (event.key === 'F2' && selected) {
      event.preventDefault()
      void renameSelected()
    }
    if (event.key === 'Escape') {
      setSelected(null)
      setSearch('')
      if (searchOpen) {
        setSearchOpen(false)
        searchToggleRef.current?.focus()
      }
    }
  }

  const isTrash = path === TRASH
  const usage = node ? nodeSize(node) : 0
  const usagePercent = Math.min(100, (usage / QUOTA) * 100)
  const crumbs = path.split('/').filter(Boolean)

  if (!node) {
    return (
      <div className="files">
        <EmptyState icon="vellum" title="Folder not found">
          This location no longer exists in the workspace.
          <button className="btn btn-sm" style={{ marginTop: 12 }} onClick={() => navigate(HOME)}>
            Go Home
          </button>
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="files app" onKeyDown={onKeyDown} tabIndex={0} onPointerDown={() => setCtx(null)}>
      <aside className="app-sidebar">
        <div className="side-group">
          <div className="side-title">Favorites</div>
          {[
            { label: 'Home', path: HOME, icon: Home },
            { label: 'Documents', path: joinPath(HOME, 'Documents'), icon: 'vellum' },
            { label: 'Pictures', path: joinPath(HOME, 'Pictures'), icon: ImageIcon },
            { label: 'Downloads', path: joinPath(HOME, 'Downloads'), icon: Download },
          ].map((entry) => (
            <button
              key={entry.label}
              className={`side-item ${path === entry.path ? 'is-active' : ''}`}
              onClick={() => navigate(entry.path)}
            >
              {entry.icon === 'vellum' ? <VellumFolderIcon size={15} /> : <entry.icon size={14} />}
              <span>{entry.label}</span>
            </button>
          ))}
        </div>

        <div className="side-group">
          <div className="side-title">Workspace</div>
          <button className={`side-item ${path === '/' ? 'is-active' : ''}`} onClick={() => navigate('/')}>
            <VellumFolderIcon size={15} />
            <span>Disrupt Drive</span>
            <span className="side-badge">ws{workspace}</span>
          </button>
          <button className={`side-item ${isTrash ? 'is-active' : ''}`} onClick={() => navigate(TRASH)}>
            <Trash2 size={14} />
            <span>Trash</span>
            {getNode(root, TRASH)?.children && Object.keys(getNode(root, TRASH)?.children ?? {}).length > 0 ? (
              <span className="side-badge">{Object.keys(getNode(root, TRASH)?.children ?? {}).length}</span>
            ) : null}
          </button>
        </div>

        <div className="side-group" style={{ marginTop: 'auto' }}>
          <div className="fs-usage">
            <div className="fs-usage-header">
              <div className="side-title">Storage</div>
              <span className="fs-usage-percent">{Math.round(usagePercent)}% used</span>
            </div>
            <div
              className="bar"
              role="meter"
              aria-label="Workspace storage used"
              aria-valuemin={0}
              aria-valuemax={QUOTA}
              aria-valuenow={usage}
              aria-valuetext={`${humanSize(usage)} of ${humanSize(QUOTA)} used`}
            >
              <span style={{ width: `${usagePercent}%` }} />
            </div>
            <div className="fs-usage-details">
              <strong>{humanSize(usage)}</strong>
              <span>of {humanSize(QUOTA)}</span>
            </div>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <div className="app-toolbar">
          <button className="tb-btn" onClick={goBack} disabled={histIndex <= 0} aria-label="Back">
            <ArrowLeft size={15} />
          </button>
          <button className="tb-btn" onClick={goForward} disabled={histIndex >= history.length - 1} aria-label="Forward">
            <ArrowRight size={15} />
          </button>
          <button className="tb-btn" onClick={() => navigate(path === '/' ? '/' : joinPath(path, '..'))} aria-label="Enclosing folder">
            <ArrowUp size={15} />
          </button>

          <nav className="crumbs" aria-label="Path">
            <button className="crumb" onClick={() => navigate('/')}>
              Disrupt
            </button>
            {crumbs.map((part, index) => {
              const target = `/${crumbs.slice(0, index + 1).join('/')}`
              const active = index === crumbs.length - 1
              return (
                <span key={target} style={{ display: 'inline-flex', alignItems: 'center' }}>
                  <span className="crumb-sep">/</span>
                  <button className={`crumb ${active ? 'is-current' : ''}`} onClick={() => navigate(target)}>
                    {part}
                  </button>
                </span>
              )
            })}
          </nav>

          <div className="app-toolbar--end">
            <button
              ref={searchToggleRef}
              className="tb-btn"
              onClick={() => {
                if (searchOpen) {
                  setSearch('')
                  setSearchOpen(false)
                } else {
                  setSearchOpen(true)
                }
              }}
              aria-label={searchOpen ? 'Close search' : 'Search this folder'}
              aria-expanded={searchOpen}
              aria-controls={`files-search-${windowId}`}
              title={searchOpen ? 'Close search' : 'Search this folder'}
            >
              {searchOpen ? <X size={14} /> : <Search size={14} />}
            </button>
            <search id={`files-search-${windowId}`} className="files-search files-search--toolbar" hidden={!searchOpen}>
              <input
                ref={searchRef}
                className="field"
                placeholder="Search"
                type="search"
                name="q"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search this folder"
              />
            </search>
            <button className="tb-btn" onClick={() => void newFolder()} aria-label="New folder" title="New folder">
              <VellumFolderIcon size={15} />
            </button>
            <button className="tb-btn" onClick={() => void newFile()} aria-label="New file" title="New file">
              <FilePlus2 size={15} />
            </button>
          </div>
        </div>

        {isTrash && (
          <div className="app-toolbar" style={{ borderTop: 'none', paddingTop: 0 }}>
            <button className="btn btn-sm" onClick={restoreSelected} disabled={!selectedNode}>
              <RotateCcw size={13} /> Restore
            </button>
            <button className="btn btn-sm btn-danger" onClick={() => void emptyTrash()}>
              <Trash2 size={13} /> Empty Trash
            </button>
            <div className="status-spacer" />
            <span className="editor-path">Items in Trash can be restored to your home folder.</span>
          </div>
        )}

        <div className="app-content" style={{ padding: 0 }}>
          {items.length === 0 ? (
            <div className="files-empty">
              <EmptyState icon={search ? Search : 'vellum'} title={search ? 'No matches' : isTrash ? 'Trash is empty' : 'Nothing here yet'}>
                {search ? `Nothing matching “${search}” in this folder.` : 'Create a folder or drag your work in from the terminal.'}
              </EmptyState>
            </div>
          ) : view === 'list' ? (
            <div className="file-list">
              <div className="file-list-head">
                <button className="fl-name" onClick={() => sortBy('name')}>
                  Name {sortKey === 'name' ? (sortAsc ? '▲' : '▼') : ''}
                </button>
                <button className="fl-dim" onClick={() => sortBy('kind')}>
                  Kind {sortKey === 'kind' ? (sortAsc ? '▲' : '▼') : ''}
                </button>
                <span className="fl-dim">Size</span>
                <button className="fl-dim" onClick={() => sortBy('modified')}>
                  Modified {sortKey === 'modified' ? (sortAsc ? '▲' : '▼') : ''}
                </button>
              </div>
              {items.map((item) => {
                const target = joinPath(path, item.name)
                return (
                  <div
                    key={item.id}
                    className={`fl-row ${selected === target ? 'is-selected' : ''}`}
                    onClick={() => setSelected(target)}
                    onDoubleClick={() => activate(item)}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      setSelected(target)
                      setCtx({ x: event.clientX, y: event.clientY, path: target, node: item })
                    }}
                  >
                    <div className="fl-name">
                      <FileGlyph node={item} size={17} />
                      <span>{item.name}</span>
                    </div>
                    <span className="fl-dim">{kindLabel(item)}</span>
                    <span className="fl-dim">{fileInfo(item)}</span>
                    <span className="fl-dim">{formatDate(item.modified)}</span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="file-grid">
              {items.map((item) => {
                const target = joinPath(path, item.name)
                const visual = item.type === 'dir' ? 'ft-icon--folder' : 'ft-icon--file'
                const image = item.mime?.startsWith('image/') ? 'ft-icon--img' : ''
                return (
                  <button
                    key={item.id}
                    className={`file-tile ${selected === target ? 'is-selected' : ''}`}
                    onClick={() => setSelected(target)}
                    onDoubleClick={() => activate(item)}
                    onContextMenu={(event) => {
                      event.preventDefault()
                      setSelected(target)
                      setCtx({ x: event.clientX, y: event.clientY, path: target, node: item })
                    }}
                    title={`${item.name}\n${kindLabel(item)}`}
                  >
                    <div className={`ft-icon ${visual} ${image}`}>
                      {isImageNode(item) && item.content ? (
                        <img src={svgDataUrl(item.content)} alt="" />
                      ) : item.type === 'dir' ? (
                        <VellumFolderIcon size={36} />
                      ) : (
                        <FileGlyph node={item} size={30} />
                      )}
                    </div>
                    <div className="ft-name">{item.name}</div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="app-statusbar files-statusbar">
          <span>{items.length} item{items.length === 1 ? '' : 's'}</span>
          {selectedNode ? (
            <span className="files-status-selection">
              <span>{selectedNode.name}</span>
              <span>·</span>
              <span>{fileInfo(selectedNode)}</span>
            </span>
          ) : null}
          <span className="status-spacer" />
          <div className="segmented" role="group" aria-label="View style">
            <button className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-label="Grid view">
              <LayoutGrid size={13} />
            </button>
            <button className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="List view">
              <List size={13} />
            </button>
          </div>
        </div>
      </div>

      {ctx ? (
        <>
          <div
            className="menu-backdrop"
            style={{ zIndex: 1098 }}
            onPointerDown={() => setCtx(null)}
            onContextMenu={(event) => {
              event.preventDefault()
              setCtx(null)
            }}
          />
          <div
            className="menu-panel"
            style={{ position: 'fixed', left: Math.min(ctx.x, window.innerWidth - 210), top: Math.min(ctx.y, window.innerHeight - 230), zIndex: 1100 }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button className="menu-item" onClick={() => activate(ctx.node)}>
              Open <span className="menu-shortcut">↩</span>
            </button>
            <button className="menu-item" onClick={() => void renameSelected()}>
              <PencilLine size={13} /> Rename… <span className="menu-shortcut">F2</span>
            </button>
            <button className="menu-item" onClick={() => { void copyText(ctx.path); notify('Path copied', ctx.path, 'files'); setCtx(null) }}>
              <ClipboardCopy size={13} /> Copy Path
            </button>
            <button className="menu-item" onClick={() => { notify(ctx.node.name, `${kindLabel(ctx.node)} · ${ctx.path}`, 'files'); setCtx(null) }}>
              <Info size={13} /> Get Info
            </button>
            <div className="menu-sep" />
            <button className="menu-item menu-item--danger" onClick={() => void removeSelected()}>
              <Trash2 size={13} /> Move to Trash
            </button>
          </div>
        </>
      ) : null}
    </div>
  )
}

function isImageNode(node: FsNode): boolean {
  return Boolean(node.mime?.startsWith('image/'))
}
