import type { WindowState } from '../system/types'
import { FilesApp } from './Files'
import { TerminalApp } from './Terminal'
import { NotesApp } from './Notes'
import { ChatApp } from './Chat'
import { CalculatorApp } from './Calculator'
import { GalleryApp, PreviewApp } from './Gallery'
import { EditorApp } from './Editor'
import { SettingsApp } from './Settings'
import { WelcomeApp } from './Welcome'
import { AboutApp } from './About'

function stringProp(props: Record<string, unknown>, key: string): string | undefined {
  const value = props[key]
  return typeof value === 'string' && value ? value : undefined
}

export function renderApp(win: WindowState) {
  const { windowId: _, ...rest } = { windowId: win.id, ...win.props }

  switch (win.appId) {
    case 'files':
      return (
        <FilesApp
          windowId={win.id}
          workspace={win.workspace}
          initialPath={stringProp(win.props, 'path') ?? stringProp(win.props, 'initialPath')}
        />
      )
    case 'terminal':
      return (
        <TerminalApp
          windowId={win.id}
          workspace={win.workspace}
          initialCommand={stringProp(win.props, 'command') ?? stringProp(win.props, 'initialCommand')}
        />
      )
    case 'notes':
      return <NotesApp windowId={win.id} workspace={win.workspace} />
    case 'chat':
      return <ChatApp windowId={win.id} workspace={win.workspace} />
    case 'calculator':
      return <CalculatorApp windowId={win.id} />
    case 'gallery':
      return <GalleryApp windowId={win.id} workspace={win.workspace} />
    case 'editor':
      return <EditorApp windowId={win.id} workspace={win.workspace} path={stringProp(win.props, 'path')} />
    case 'preview':
      return <PreviewApp windowId={win.id} workspace={win.workspace} path={stringProp(win.props, 'path')} />
    case 'settings':
      return <SettingsApp windowId={win.id} workspace={win.workspace} />
    case 'welcome':
      return <WelcomeApp windowId={win.id} workspace={win.workspace} />
    case 'about':
      return <AboutApp windowId={win.id} />
    default:
      void rest
      return null
  }
}
