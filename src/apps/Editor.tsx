import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { ReactNode } from 'react'
import { Check, Eye, FileText, PencilLine, Save } from 'lucide-react'
import { HOME, basename, dirname, getNode, joinPath, mimeForName, uniqueName, writeFile } from '../system/fs'
import { useOS } from '../system/store'
import { useWindowTitle, EmptyState } from './shared'

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = []
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
  let last = 0
  let match: RegExpExecArray | null
  let index = 0
  while ((match = regex.exec(text))) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('**')) parts.push(<strong key={`${keyPrefix}-${index++}`}>{token.slice(2, -2)}</strong>)
    else if (token.startsWith('`')) parts.push(<code key={`${keyPrefix}-${index++}`}>{token.slice(1, -1)}</code>)
    else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (linkMatch && /^(https?:|mailto:)/.test(linkMatch[2])) {
        parts.push(
          <a key={`${keyPrefix}-${index++}`} href={linkMatch[2]} target="_blank" rel="noreferrer noopener">
            {linkMatch[1]}
          </a>,
        )
      } else {
        parts.push(token)
      }
    } else parts.push(<em key={`${keyPrefix}-${index++}`}>{token.slice(1, -1)}</em>)
    last = match.index + token.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.split('\n')
    const nodes: ReactNode[] = []
    let index = 0
    let key = 0
    while (index < lines.length) {
      const line = lines[index]
      if (/^```/.test(line)) {
        const language = line.replace(/^```/, '').trim()
        const code: string[] = []
        index++
        while (index < lines.length && !/^```/.test(lines[index])) code.push(lines[index++])
        index++
        nodes.push(
          <pre key={`b-${key++}`} data-lang={language}>
            <code>{code.join('\n')}</code>
          </pre>,
        )
        continue
      }
      if (!line.trim()) {
        index++
        continue
      }
      if (/^#{1,3}\s/.test(line)) {
        const level = line.match(/^#+/)?.[0].length ?? 1
        const content = line.replace(/^#{1,3}\s/, '')
        if (level === 1) nodes.push(<h1 key={`b-${key++}`}>{inline(content, `h${key}`)}</h1>)
        else if (level === 2) nodes.push(<h2 key={`b-${key++}`}>{inline(content, `h${key}`)}</h2>)
        else nodes.push(<h3 key={`b-${key++}`}>{inline(content, `h${key}`)}</h3>)
        index++
        continue
      }
      if (/^(\*{3,}|-{3,}|_{3,})$/.test(line.trim())) {
        nodes.push(<hr key={`b-${key++}`} />)
        index++
        continue
      }
      if (/^>\s?/.test(line)) {
        const quote: string[] = []
        while (index < lines.length && /^>\s?/.test(lines[index])) quote.push(lines[index++].replace(/^>\s?/, ''))
        nodes.push(<blockquote key={`b-${key++}`}>{inline(quote.join(' '), `q${key}`)}</blockquote>)
        continue
      }
      if (/^[-*+]\s/.test(line)) {
        const items: string[] = []
        while (index < lines.length && /^[-*+]\s/.test(lines[index])) items.push(lines[index++].replace(/^[-*+]\s/, ''))
        nodes.push(
          <ul key={`b-${key++}`}>
            {items.map((item, itemIndex) => (
              <li key={`${key}-${itemIndex}`}>{inline(item, `li${key}-${itemIndex}`)}</li>
            ))}
          </ul>,
        )
        continue
      }
      if (/^\d+\.\s/.test(line)) {
        const items: string[] = []
        while (index < lines.length && /^\d+\.\s/.test(lines[index])) items.push(lines[index++].replace(/^\d+\.\s/, ''))
        nodes.push(
          <ol key={`b-${key++}`}>
            {items.map((item, itemIndex) => (
              <li key={`${key}-${itemIndex}`}>{inline(item, `oli${key}-${itemIndex}`)}</li>
            ))}
          </ol>,
        )
        continue
      }
      const paragraph: string[] = []
      while (
        index < lines.length &&
        lines[index].trim() &&
        !/^```/.test(lines[index]) &&
        !/^#{1,3}\s/.test(lines[index]) &&
        !/^[-*+]\s/.test(lines[index]) &&
        !/^\d+\.\s/.test(lines[index]) &&
        !/^>\s?/.test(lines[index])
      ) {
        paragraph.push(lines[index++])
      }
      nodes.push(<p key={`b-${key++}`}>{inline(paragraph.join(' '), `p${key}`)}</p>)
    }
    return nodes
  }, [text])

  if (!text.trim()) return <div className="md-preview"><p>Nothing to preview yet. Start typing.</p></div>
  return <div className="md-preview">{blocks}</div>
}

export function EditorApp({
  windowId,
  workspace,
  path,
}: {
  windowId: string
  workspace: number
  path?: string
}) {
  const root = useOS((s) => s.filesystems[workspace])
  const updateFs = useOS((s) => s.updateFs)
  const notify = useOS((s) => s.notify)
  const [filePath, setFilePath] = useState(() => {
    if (path && getNode(root, path)?.type === 'file') return path
    const home = getNode(root, HOME)
    return home ? joinPath(HOME, uniqueName(home, 'Untitled.md')) : joinPath(HOME, 'Untitled.md')
  })
  const node = getNode(root, filePath)
  const [content, setContent] = useState(node?.content ?? '')
  const [saved, setSaved] = useState(node?.content ?? '')
  const [mode, setMode] = useState<'write' | 'preview'>('write')
  const [savedFlash, setSavedFlash] = useState(false)
  const loadedPath = useRef(filePath)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const flashTimer = useRef<number | null>(null)

  const fileName = basename(filePath)
  useWindowTitle(windowId, fileName || 'Text Editor')
  const dirty = content !== saved
  const isMarkdown = filePath.toLowerCase().endsWith('.md') || filePath.toLowerCase().endsWith('.markdown')

  useEffect(() => {
    if (path && path !== loadedPath.current && getNode(root, path)?.type === 'file') {
      loadedPath.current = path
      setFilePath(path)
      const next = getNode(root, path)?.content ?? ''
      setContent(next)
      setSaved(next)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path])

  useEffect(() => {
    if (content === saved) return
    const id = window.setTimeout(() => {
      try {
        updateFs(workspace, (fsRoot) => {
          const existing = getNode(fsRoot, filePath)
          if (!existing) {
            const parent = getNode(fsRoot, dirname(filePath))
            if (!parent || parent.type !== 'dir') return fsRoot
            return writeFile(fsRoot, filePath, content, mimeForName(filePath))
          }
          return writeFile(fsRoot, filePath, content, mimeForName(filePath))
        })
        setSaved(content)
      } catch (error) {
        notify('Could not save file', error instanceof Error ? error.message : String(error), 'editor')
      }
    }, 700)
    return () => window.clearTimeout(id)
  }, [content, saved, filePath, updateFs, workspace, notify])

  useEffect(
    () => () => {
      if (flashTimer.current) window.clearTimeout(flashTimer.current)
    },
    [],
  )

  const saveNow = () => {
    try {
      updateFs(workspace, (fsRoot) => writeFile(fsRoot, filePath, content, mimeForName(filePath)))
      setSaved(content)
      setSavedFlash(true)
      if (flashTimer.current) window.clearTimeout(flashTimer.current)
      flashTimer.current = window.setTimeout(() => setSavedFlash(false), 1400)
    } catch (error) {
      notify('Save failed', error instanceof Error ? error.message : String(error), 'editor')
    }
  }

  const saveAs = async () => {
    const next = await useOS.getState().prompt({
      title: 'Save As',
      body: dirname(filePath),
      initialValue: fileName,
      confirmLabel: 'Save',
    })
    if (!next?.trim()) return
    const target = joinPath(dirname(filePath), next.trim())
    const parent = getNode(root, dirname(filePath))
    if (!parent || parent.type !== 'dir') {
      notify('Folder missing', dirname(filePath), 'editor')
      return
    }
    try {
      updateFs(workspace, (fsRoot) => writeFile(fsRoot, target, content, mimeForName(target)))
      setFilePath(target)
      setSaved(content)
      notify('Saved new file', target, 'editor')
    } catch (error) {
      notify('Save failed', error instanceof Error ? error.message : String(error), 'editor')
    }
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      saveNow()
      return
    }
    if (event.key === 'Tab') {
      event.preventDefault()
      const area = event.currentTarget
      const start = area.selectionStart
      const end = area.selectionEnd
      const next = `${content.slice(0, start)}  ${content.slice(end)}`
      setContent(next)
      requestAnimationFrame(() => {
        area.selectionStart = area.selectionEnd = start + 2
      })
    }
  }

  const lines = content.split('\n').length
  const words = content.trim() ? content.trim().split(/\s+/).length : 0

  if (!node) {
    return (
      <div className="app editor-app">
        <div className="app-toolbar">
          <span className="editor-path">{filePath}</span>
        </div>
        <div className="app-content">
          <EmptyState icon={FileText} title="This file no longer exists">
            It may have been moved or deleted from the workspace.
            <button className="btn btn-sm" style={{ marginTop: 12 }} onClick={() => useOS.getState().openApp('files', { path: dirname(filePath) })}>
              Browse folder
            </button>
          </EmptyState>
        </div>
      </div>
    )
  }

  return (
    <div className="app editor-app">
      <div className="app-toolbar">
        <div className="editor-path" title={filePath}>
          {filePath.replace(HOME, '~')}
        </div>
        <span className={`setting-value ${dirty ? '' : 'is-saved'}`}>{dirty ? 'Unsaved' : savedFlash ? 'Saved' : 'Synced'}</span>
        <div className="status-spacer" />
        {isMarkdown ? (
          <div className="segmented" role="group" aria-label="Editor mode">
            <button className={mode === 'write' ? 'is-active' : ''} onClick={() => setMode('write')} aria-label="Write">
              <PencilLine size={13} />
            </button>
            <button className={mode === 'preview' ? 'is-active' : ''} onClick={() => setMode('preview')} aria-label="Preview">
              <Eye size={13} />
            </button>
          </div>
        ) : null}
        <button className="tb-btn" onClick={() => void saveAs()} aria-label="Save as">
          <FileText size={14} />
        </button>
        <button className="tb-btn" onClick={saveNow} aria-label="Save">
          {savedFlash && !dirty ? <Check size={14} /> : <Save size={14} />}
        </button>
      </div>

      {mode === 'preview' && isMarkdown ? (
        <div className="app-content" style={{ padding: 0, overflow: 'auto' }}>
          <Markdown text={content} />
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          className="editor-textarea"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          placeholder="Start writing…"
          aria-label={`Editing ${fileName}`}
        />
      )}

      <div className="app-statusbar">
        <span>{lines} lines</span>
        <span>{words} words</span>
        <span>{content.length} characters</span>
        <span className="status-spacer" />
        <span>Markdown</span>
        <span>UTF-8</span>
        <span>{dirty ? 'Auto-save pending' : 'Saved to sandbox'}</span>
      </div>
    </div>
  )
}
