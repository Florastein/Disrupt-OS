import { collab } from '../../collab'
import { useOS } from '../../store'
import { A, paint } from '../ansi'
import type { Command } from '../types'

const appLabel = (app: string) => {
  const labels: Record<string, string> = {
    files: 'Files',
    terminal: 'Terminal',
    notes: 'Shared Notes',
    chat: 'Workspace Chat',
    settings: 'Settings',
    calculator: 'Calculator',
    gallery: 'Gallery',
    desktop: 'Desktop',
    editor: 'Editor',
    preview: 'Preview',
  }
  return labels[app] ?? app
}

const who: Command = {
  name: 'who',
  usage: 'who',
  description: 'List collaborators connected to the OS',
  group: 'Collaboration',
  run: () => {
    const snapshot = collab.getSnapshot()
    if (!snapshot.collaborators.length) {
      return { stdout: paint('No peers yet. Open a second browser tab to collaborate.\n', A.gray) }
    }
    const lines = [paint('USER            WORKSPACE  APP              STATUS', A.bold)]
    for (const person of snapshot.collaborators) {
      const isSelf = person.id === snapshot.selfId
      const name = `${person.name}${isSelf ? paint(' (you)', A.gray) : ''}`
      lines.push(
        `${name.padEnd(isSelf ? 24 : 16)} ws${person.workspace}        ${appLabel(person.app).padEnd(17)} ${person.typing ? paint('typing…', A.brightYellow) : paint('online', A.brightGreen)}`,
      )
    }
    lines.push('')
    lines.push(paint(`transport: ${snapshot.status} · ${snapshot.serverUrl}`, A.gray))
    return { stdout: lines.join('\n') + '\n' }
  },
}

const share: Command = {
  name: 'share',
  usage: 'share',
  description: 'Copy the collaboration link for this workspace',
  group: 'Collaboration',
  run: async () => {
    const url = collab.shareUrl()
    let copied = false
    try {
      await navigator.clipboard.writeText(url)
      copied = true
    } catch {
      copied = false
    }
    const snapshot = collab.getSnapshot()
    return {
      stdout: [
        paint('Collaboration link', A.bold),
        `  ${paint(url, A.accentSoft)}`,
        '',
        `${paint('Room', A.bold)}: private invite room    ${paint('Transport', A.bold)}: ${snapshot.status}`,
        `${paint('Server', A.bold)}: ${snapshot.serverUrl}`,
        copied ? paint('✓ Copied to clipboard — open it in another tab or on another device on this network.\n', A.brightGreen) : paint('Copy the link above to invite a collaborator.\n', A.gray),
      ].join('\n'),
    }
  },
}

const chatCmd: Command = {
  name: 'chat',
  usage: 'chat message…',
  description: 'Send a message to the workspace chat',
  group: 'Collaboration',
  run: (ctx) => {
    const text = ctx.args.join(' ').trim()
    if (!text) return { stderr: 'chat: missing message\n', code: 1 }
    const self = collab.self()
    const state = useOS.getState()
    collab.sendChat(ctx.host.workspace, {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: self?.name ?? state.settings.displayName,
      color: self?.color ?? state.settings.userColor,
      text,
      at: Date.now(),
    })
    return { stdout: paint(`Sent to workspace ${ctx.host.workspace} chat.\n`, A.gray) }
  },
}

const note: Command = {
  name: 'note',
  usage: 'note',
  description: 'Preview this workspace’s shared notes',
  group: 'Collaboration',
  run: (ctx) => {
    const text = collab.notes(ctx.host.workspace).toString()
    const title = collab.notesTitle(ctx.host.workspace)
    if (!text.trim()) {
      return { stdout: paint(`${title}\n\nEmpty document — open Shared Notes to start writing together.\n`, A.gray) }
    }
    const lines = text.split('\n')
    const preview = lines.slice(0, 24).join('\n')
    return {
      stdout: `${paint(title, A.bold, A.brightYellow)}\n\n${preview}\n${lines.length > 24 ? paint(`… ${lines.length - 24} more lines\n`, A.gray) : ''}`,
    }
  },
}

const follow: Command = {
  name: 'follow',
  usage: 'follow name',
  description: 'Jump to the workspace a collaborator is in',
  group: 'Collaboration',
  run: (ctx) => {
    const target = ctx.args.join(' ').toLowerCase()
    if (!target) return { stderr: 'follow: specify a collaborator name\n', code: 1 }
    const person = collab.getSnapshot().collaborators.find((c) => c.name.toLowerCase() === target || c.name.toLowerCase().startsWith(target))
    if (!person) return { stderr: `follow: '${ctx.args.join(' ')}' is not online\n`, code: 1 }
    useOS.getState().setWorkspace(person.workspace)
    return { stdout: `Following ${paint(person.name, A.bold)} to workspace ${person.workspace}…\n` }
  },
}

const rooms: Command = {
  name: 'rooms',
  usage: 'rooms',
  description: 'List connected workspaces and their peers',
  group: 'Collaboration',
  run: () => {
    const state = useOS.getState()
    const snapshot = collab.getSnapshot()
    const lines = [paint('WORKSPACE  PEERS  COLLABORATORS', A.bold)]
    for (let i = 1; i <= state.settings.workspaceCount; i++) {
      const peers = snapshot.collaborators.filter((c) => c.workspace === i)
      lines.push(
        `${state.workspace === i ? paint('▸', A.brightGreen) : ' '} ws${i}       ${String(peers.length).padStart(2)}     ${peers.map((p) => p.name).join(', ') || paint('empty', A.gray)}`,
      )
    }
    lines.push('')
    lines.push(paint(`transport ${snapshot.status} · ${snapshot.serverUrl}`, A.gray))
    return { stdout: lines.join('\n') + '\n' }
  },
}

export const collabCommands: Command[] = [who, share, chatCmd, note, follow, rooms]
