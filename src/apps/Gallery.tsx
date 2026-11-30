import { useMemo, useState } from 'react'
import { Images, Search } from 'lucide-react'
import { HOME, basename, getNode, isImage, joinPath, svgDataUrl, walk } from '../system/fs'
import type { FsNode } from '../system/types'
import { useOS } from '../system/store'
import { EmptyState, useWindowTitle } from './shared'
import { VellumFolderIcon } from '../components/VellumFolderIcon'

interface Artwork {
  path: string
  node: FsNode
}

export function GalleryApp({ windowId, workspace }: { windowId: string; workspace: number }) {
  const root = useOS((s) => s.filesystems[workspace])
  const openApp = useOS((s) => s.openApp)
  const [query, setQuery] = useState('')
  useWindowTitle(windowId, 'Gallery')

  const artworks = useMemo(() => {
    const list: Artwork[] = []
    walk(root, '/', (node, path) => {
      if (node.type === 'file' && isImage(node) && node.content) list.push({ path, node })
    })
    return list.sort((a, b) => a.path.localeCompare(b.path))
  }, [root])

  const filtered = query.trim()
    ? artworks.filter((art) => art.node.name.toLowerCase().includes(query.trim().toLowerCase()))
    : artworks

  return (
    <div className="app">
      <div className="gallery">
        <div className="app-toolbar">
          <Images size={15} style={{ color: 'var(--text-2)' }} />
          <strong style={{ fontWeight: 600, fontSize: 12 }}>Workspace Artwork</strong>
          <span className="setting-value">{artworks.length} images</span>
          <div className="app-toolbar--end">
            <div className="files-search">
              <Search size={13} />
              <input
                className="field"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter"
                aria-label="Filter artwork"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="app-content">
            <EmptyState icon={Images} title={query ? 'No artwork matches' : 'No artwork yet'}>
              {query ? `Nothing matching “${query}”.` : 'Drop images into Pictures from the terminal or Files to see them here.'}
              <div style={{ marginTop: 14 }}>
                <button className="btn btn-sm" onClick={() => openApp('files', { path: joinPath(HOME, 'Pictures') })}>
                  <VellumFolderIcon size={14} /> Open Pictures
                </button>
              </div>
            </EmptyState>
          </div>
        ) : (
          <div className="app-content" style={{ padding: 0 }}>
            <div className="gallery-grid">
              {filtered.map((art) => (
                <button
                  key={art.path}
                  className="gallery-tile"
                  onClick={() => openApp('preview', { path: art.path })}
                  title={art.path}
                >
                  <img src={svgDataUrl(art.node.content ?? '')} alt={art.node.name} loading="lazy" />
                  <span className="gallery-caption">{basename(art.path)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="app-statusbar">
          <span>{filtered.length} shown</span>
          <span className="status-spacer" />
          <span>Sandbox artwork · ws{workspace}</span>
        </div>
      </div>
    </div>
  )
}

export function PreviewApp({
  windowId,
  workspace,
  path,
}: {
  windowId: string
  workspace: number
  path?: string
}) {
  const root = useOS((s) => s.filesystems[workspace])
  const notify = useOS((s) => s.notify)
  const [zoom, setZoom] = useState(1)
  const node = path ? getNode(root, path) : null
  useWindowTitle(windowId, node ? `Preview — ${node.name}` : 'Preview')

  const dimensions = useMemo(() => {
    const match = node?.content?.match(/viewBox=["']([^"']+)["']/i)
    if (match) {
      const parts = match[1].split(/\s+/)
      if (parts.length === 4) return `${Math.round(Number(parts[2]))} × ${Math.round(Number(parts[3]))}`
    }
    return 'Vector'
  }, [node])

  if (!path || !node || !isImage(node)) {
    return (
      <div className="app">
        <div className="preview-app">
          <EmptyState icon={Images} title="Nothing to preview">
            Open an image from Gallery or Files to inspect it here.
            <div style={{ marginTop: 14 }}>
              <button className="btn btn-sm" onClick={() => useOS.getState().openApp('gallery')}>
                Open Gallery
              </button>
            </div>
          </EmptyState>
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <div className="preview-app">
        <div className="app-toolbar">
          <span className="editor-path" title={path}>
            {path.replace(HOME, '~')}
          </span>
          <div className="status-spacer" />
          <button className="tb-btn" onClick={() => setZoom((value) => Math.max(0.4, +(value - 0.2).toFixed(2)))} aria-label="Zoom out">
            −
          </button>
          <span className="setting-value" style={{ minWidth: 38, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button className="tb-btn" onClick={() => setZoom((value) => Math.min(3, +(value + 0.2).toFixed(2)))} aria-label="Zoom in">
            +
          </button>
          <button className="tb-btn" onClick={() => setZoom(1)} aria-label="Reset zoom">
            Fit
          </button>
        </div>

        <div className="preview-stage" onClick={() => setZoom((value) => (value === 1 ? 1.5 : 1))}>
          <img
            className="preview-image"
            src={svgDataUrl(node.content ?? '')}
            alt={node.name}
            style={{ transform: `scale(${zoom})`, cursor: zoom > 1 ? 'zoom-out' : 'zoom-in' }}
          />
        </div>

        <div className="preview-info">
          <span>{node.name}</span>
          <span>·</span>
          <span>{dimensions}</span>
          <span>·</span>
          <span>{node.mime}</span>
          <span className="status-spacer" />
          <button
            className="tb-btn"
            onClick={() => {
              useOS.getState().openApp('editor', { path })
              notify('Opening source', node.name, 'preview')
            }}
          >
            View source
          </button>
        </div>
      </div>
    </div>
  )
}
