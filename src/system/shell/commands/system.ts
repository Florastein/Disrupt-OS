import { ACCENTS, WALLPAPERS } from '../../apps'
import { collab } from '../../collab'
import { HOME, humanSize, nodeSize } from '../../fs'
import { useOS } from '../../store'
import { A, paint } from '../ansi'
import { commandsByGroup, getCommand } from '../registry'
import type { Command, CommandContext } from '../types'

const BOOT_TIME = Date.now() - 1000 * 60 * 41

function statusDot(status: 'running' | 'stopped' | 'failed'): string {
  if (status === 'running') return paint('●', A.brightGreen)
  if (status === 'failed') return paint('●', A.brightRed)
  return paint('○', A.gray)
}

function uptimeText(): string {
  const minutes = Math.floor((Date.now() - BOOT_TIME) / 60000)
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`
}

function userHost(ctx: CommandContext): string {
  return `${ctx.session.env.USER ?? 'Guest'}@${ctx.session.env.HOSTNAME ?? 'disrupt'}`
}

function terminalWidth(): number {
  return 92
}

const whoami: Command = {
  name: 'whoami',
  usage: 'whoami',
  description: 'Print the effective user',
  group: 'System',
  run: (ctx) => ({ stdout: `${ctx.session.env.USER ?? 'Guest'}\n` }),
}

const hostname: Command = {
  name: 'hostname',
  usage: 'hostname',
  description: 'Print the sandbox hostname',
  group: 'System',
  run: (ctx) => ({ stdout: `${ctx.session.env.HOSTNAME ?? 'disrupt'}\n` }),
}

const id: Command = {
  name: 'id',
  usage: 'id',
  description: 'Print user and group identities',
  group: 'System',
  run: (ctx) => {
    const user = ctx.session.env.USER ?? 'Guest'
    return {
      stdout:
        `uid=1000(${user}) gid=1000(${user}) groups=1000(${user}),27(sandbox),999(collab)\n` +
        paint('note: identities are virtual; the sandbox has no host privileges\n', A.gray),
    }
  },
}

const uname: Command = {
  name: 'uname',
  usage: 'uname [-a]',
  description: 'Print system information',
  group: 'System',
  run: (ctx) => {
    if (ctx.args.includes('-a') || ctx.args.includes('--all')) {
      return { stdout: 'Disrupt OS 1.0.0-liquid #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux\n' }
    }
    return { stdout: 'Disrupt\n' }
  },
}

const date: Command = {
  name: 'date',
  usage: 'date',
  description: 'Print the current date and time',
  group: 'System',
  run: () => ({ stdout: `${new Date().toString()}\n` }),
}

const uptime: Command = {
  name: 'uptime',
  usage: 'uptime',
  description: 'Show how long the sandbox has been running',
  group: 'System',
  run: () => {
    const now = new Date()
    const users = Math.max(1, collab.onlineCount())
    return {
      stdout: ` ${now.toLocaleTimeString('en-US', { hour12: false })} up ${uptimeText()},  ${users} user${users === 1 ? '' : 's'},  load average: 0.14, 0.09, 0.05\n`,
    }
  },
}

const env: Command = {
  name: 'env',
  usage: 'env',
  description: 'Print environment variables',
  group: 'System',
  run: (ctx) => ({
    stdout: Object.entries({ ...ctx.session.env, PWD: ctx.session.cwd })
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${paint(key, A.accentSoft)}=${value}`)
      .join('\n') + '\n',
  }),
}

const exportCmd: Command = {
  name: 'export',
  usage: 'export KEY=value…',
  description: 'Set environment variables',
  group: 'System',
  run: (ctx) => {
    if (!ctx.args.length) return env.run(ctx)
    for (const arg of ctx.args) {
      const index = arg.indexOf('=')
      if (index === -1) ctx.session.env[arg] = ''
      else ctx.session.env[arg.slice(0, index)] = arg.slice(index + 1)
    }
    return {}
  },
}

const alias: Command = {
  name: 'alias',
  usage: 'alias [name=command…]',
  description: 'Create or list command aliases',
  group: 'System',
  run: (ctx) => {
    if (!ctx.args.length) {
      const entries = Object.entries(ctx.session.aliases)
      return { stdout: entries.map(([key, value]) => `alias ${paint(key, A.brightYellow)}='${value}'`).join('\n') + (entries.length ? '\n' : '') }
    }
    for (const arg of ctx.args) {
      const index = arg.indexOf('=')
      if (index === -1) {
        const value = ctx.session.aliases[arg]
        return value ? { stdout: `alias ${arg}='${value}'\n` } : { stderr: `alias: ${arg}: not found\n`, code: 1 }
      }
      ctx.session.aliases[arg.slice(0, index)] = arg.slice(index + 1)
    }
    return {}
  },
}

const unalias: Command = {
  name: 'unalias',
  usage: 'unalias name…',
  description: 'Remove command aliases',
  group: 'System',
  run: (ctx) => {
    for (const name of ctx.args) delete ctx.session.aliases[name]
    return {}
  },
}

const history: Command = {
  name: 'history',
  usage: 'history [-c]',
  description: 'Show command history',
  group: 'System',
  run: (ctx) => {
    if (ctx.args.includes('-c')) {
      ctx.host.clearHistory()
      return {}
    }
    const entries = ctx.host.getHistory()
    return {
      stdout: entries
        .map((line, index) => `${paint(String(index + 1).padStart(4), A.gray)}  ${line}`)
        .join('\n') + (entries.length ? '\n' : ''),
    }
  },
}

const clear: Command = {
  name: 'clear',
  usage: 'clear',
  description: 'Clear the terminal scrollback',
  group: 'System',
  run: () => ({ clear: true }),
}

const exit: Command = {
  name: 'exit',
  usage: 'exit',
  description: 'Close this terminal session',
  group: 'System',
  run: () => ({ exit: true }),
}

const help: Command = {
  name: 'help',
  usage: 'help [command]',
  description: 'List commands or explain one',
  group: 'System',
  run: (ctx) => {
    if (ctx.args[0]) {
      const command = getCommand(ctx.args[0])
      if (!command) return { stderr: `help: no help for '${ctx.args[0]}'\n`, code: 1 }
      return {
        stdout: `${paint(command.name, A.bold, A.brightYellow)} — ${command.description}\n${paint('usage:', A.gray)} ${command.usage}\n`,
      }
    }
    const groups = commandsByGroup()
    const lines: string[] = [
      `${paint('Disrupt shell', A.bold, A.accent)} ${paint('· modular sandbox runtime', A.gray)}`,
      '',
    ]
    for (const [group, commands] of Object.entries(groups)) {
      lines.push(paint(group, A.bold, A.violet))
      const width = Math.max(...commands.map((c) => c.name.length)) + 4
      for (const command of commands) {
        lines.push(`  ${paint(command.name.padEnd(width), A.brightCyan)}${paint(command.description, A.gray)}`)
      }
      lines.push('')
    }
    lines.push(paint('Pipes, &&, ||, ;, redirection (> >> <), globs and $VARS are supported.', A.gray))
    lines.push(paint('Try: neofetch · tree · ps · docker ps · workspace ls · who', A.accentSoft))
    return { stdout: lines.join('\n') + '\n' }
  },
}

const man: Command = {
  name: 'man',
  usage: 'man command',
  description: 'Show a manual entry',
  group: 'System',
  run: (ctx) => {
    const name = ctx.args[0]
    if (!name) return { stderr: 'What manual page do you want?\n', code: 1 }
    const command = getCommand(name)
    if (!command) return { stderr: `No manual entry for ${name}\n`, code: 1 }
    return {
      stdout: [
        paint(command.name.toUpperCase(), A.bold, A.accent),
        '',
        paint('NAME', A.bold),
        `    ${command.name} — ${command.description}`,
        '',
        paint('SYNOPSIS', A.bold),
        `    ${command.usage}`,
        '',
        paint('GROUP', A.bold),
        `    ${command.group}`,
        '',
        paint('NOTES', A.bold),
        paint('    Runs inside the workspace sandbox. No host access is possible.', A.gray),
        '',
      ].join('\n'),
    }
  },
}

const neofetch: Command = {
  name: 'neofetch',
  usage: 'neofetch',
  description: 'Show system information with flair',
  group: 'System',
  run: (ctx) => {
    const state = useOS.getState()
    const fs = state.filesystems[state.workspace]
    const used = fs ? nodeSize(fs) : 0
    const collaborators = collab.onlineCount()
    const logo = [
      '          ▄▄▄▄▄▄▄          ',
      '       ▄█████████▄       ',
      '     ▄███▀     ▀███▄     ',
      '    ███▀   ▄▄▄   ▀███    ',
      '   ███    █████    ███   ',
      '   ██     █████     ██   ',
      '   ███    ▀▀▀▀▀    ███   ',
      '    ███▄         ▄███    ',
      '     ▀███▄  ▄▄ ▄███▀     ',
      '       ▀█████████▀       ',
      '          ▀▀▀▀▀          ',
    ].map((line) => paint(line, A.accent))
    const info = [
      paint(userHost(ctx), A.bold, A.accent),
      paint('──────────────────────────────', A.gray),
      `${paint('OS', A.bold)}: Disrupt OS 1.0 (Liquid) x86_64`,
      `${paint('Host', A.bold)}: browser-native desktop`,
      `${paint('Kernel', A.bold)}: 1.0.0-liquid`,
      `${paint('Uptime', A.bold)}: ${uptimeText()}`,
      `${paint('Packages', A.bold)}: ${Object.values(state.system.packages).filter((p) => p.installed).length} (apt)`,
      `${paint('Shell', A.bold)}: lumen-sh 1.0`,
      `${paint('Resolution', A.bold)}: ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '1440x900'}`,
      `${paint('WM', A.bold)}: lumen-compositor (liquid)`,
      `${paint('Workspace', A.bold)}: ${state.workspace} of ${state.settings.workspaceCount}`,
      `${paint('Collab', A.bold)}: ${collaborators} online · ${collab.getSnapshot().status}`,
      `${paint('Storage', A.bold)}: ${humanSize(used)} / 512 MB`,
      `${paint('Memory', A.bold)}: 3.1 GiB / 8.0 GiB`,
    ]
    const lines: string[] = []
    const rows = Math.max(logo.length, info.length)
    for (let i = 0; i < rows; i++) {
      lines.push(`${(logo[i] ?? ' '.repeat(27)).padEnd(27)}  ${info[i] ?? ''}`)
    }
    lines.push('')
    lines.push('  ' + ['#0a84ff', '#bf5af2', '#ff375f', '#30d158', '#ff9f0a', '#5ac8fa', '#8e93a3']
      .map((color) => `\u001b[48;2;${parseInt(color.slice(1, 3), 16)};${parseInt(color.slice(3, 5), 16)};${parseInt(color.slice(5, 7), 16)}m   `)
      .join('') + A.reset)
    return { stdout: lines.join('\n') + '\n' }
  },
}

const ps: Command = {
  name: 'ps',
  usage: 'ps [aux]',
  description: 'List sandbox processes',
  group: 'System',
  run: () => {
    const state = useOS.getState()
    const services = Object.entries(state.system.services).filter(([, s]) => s.status === 'running')
    const lines = [
      paint('  PID TTY          TIME CMD', A.bold),
      ` 1337 pts/0    00:00:02 ${paint('lumen-sh', A.brightGreen)}`,
      ` 1201 pts/0    00:00:00 ${paint('lumen-compositor', A.gray)}`,
      ...services.map(([name, service], index) => {
        const pid = service.pid ?? 1400 + index
        return `${String(pid).padStart(5)} ?        00:00:${String(index + 1).padStart(2, '0')} ${paint(name, A.brightCyan)}`
      }),
    ]
    return { stdout: lines.join('\n') + '\n' }
  },
}

const top: Command = {
  name: 'top',
  usage: 'top',
  description: 'Snapshot of processes and load',
  group: 'System',
  run: () => {
    const state = useOS.getState()
    const services = Object.entries(state.system.services).filter(([, s]) => s.status === 'running')
    const lines = [
      paint(`top - ${new Date().toLocaleTimeString('en-US', { hour12: false })} up ${uptimeText()},  1 user`, A.bold),
      paint('Tasks: 8 total, 5 running, 3 sleeping', A.gray),
      `%Cpu(s):  ${paint('14.2', A.brightGreen)} us,  2.1 sy, 83.7 id`,
      `MiB Mem :  8192.0 total, 4211.2 free, 3174.8 used`,
      '',
      paint('  PID USER      %CPU  %MEM  COMMAND', A.bold),
      ` 1337 lumen      1.2   0.4  lumen-sh`,
      ...services.map(([name], index) => ` ${String(1450 + index).padStart(5)} lumen      ${(Math.random() * 3).toFixed(1)}   0.8  ${name}`),
    ]
    return { stdout: lines.join('\n') + '\n' }
  },
}

const kill: Command = {
  name: 'kill',
  usage: 'kill [-9] pid',
  description: 'Stop a sandbox service by pid',
  group: 'System',
  run: (ctx) => {
    const pid = Number(ctx.args.filter((a) => !a.startsWith('-'))[0])
    if (!pid) return { stderr: 'kill: usage: kill [-9] pid\n', code: 1 }
    const state = useOS.getState()
    const entry = Object.entries(state.system.services).find(([, service]) => service.pid === pid)
    if (!entry) return { stderr: `kill: (${pid}) - No such process\n`, code: 1 }
    state.setService(entry[0], { status: 'stopped', pid: undefined })
    return { stdout: paint(`[${entry[0]}] terminated (pid ${pid})\n`, A.yellow) }
  },
}

const df: Command = {
  name: 'df',
  usage: 'df [-h]',
  description: 'Report filesystem usage',
  group: 'System',
  run: () => {
    const state = useOS.getState()
    const fs = state.filesystems[state.workspace]
    const used = fs ? nodeSize(fs) : 0
    const quota = 512 * 1024 * 1024
    const percent = Math.min(100, Math.round((used / quota) * 100))
    return {
      stdout: [
        paint('Filesystem      Size  Used Avail Use% Mounted on', A.bold),
        `dev/workspace${state.workspace}   512M  ${humanSize(used).padStart(5)}  511M  ${String(percent).padStart(2)}% /workspaces/ws${state.workspace}`,
        `overlay          8.0G  3.1G  4.9G  39% /`,
        `tmpfs            2.0G     0  2.0G   0% /tmp`,
        '',
      ].join('\n'),
    }
  },
}

const free: Command = {
  name: 'free',
  usage: 'free [-h]',
  description: 'Show memory usage',
  group: 'System',
  run: () => ({
    stdout: [
      paint('               total        used        free      shared  buff/cache', A.bold),
      'Mem:           8.0Gi       3.1Gi       4.2Gi       128Mi       700Mi',
      'Swap:          2.0Gi          0B       2.0Gi',
      '',
    ].join('\n'),
  }),
}

const mount: Command = {
  name: 'mount',
  usage: 'mount',
  description: 'List mounted sandbox filesystems',
  group: 'System',
  run: (ctx) => {
    const ws = ctx.host.workspace
    return {
      stdout: [
        `overlay on / type overlay (ro,relatime,lumen)`,
        `tmpfs on /tmp type tmpfs (rw,nosuid,nodev,size=2048m)`,
        `workspace${ws} on /home/lumen type virtiofs (rw,isolated,container=ws${ws})`,
        `proc on /proc type proc (ro,nosuid,nodev)`,
        '',
        paint(`All mounts are virtual and scoped to workspace ${ws}.`, A.gray),
        '',
      ].join('\n'),
    }
  },
}

const sandbox: Command = {
  name: 'sandbox',
  usage: 'sandbox [status]',
  description: 'Show sandbox isolation status',
  group: 'Sandbox',
  run: (ctx) => {
    const state = useOS.getState()
    const lines = [
      `${paint('runtime', A.bold)}      lumen-wasm 1.4 (virtual container)`,
      `${paint('workspace', A.bold)}    ws${ctx.host.workspace} of ${state.settings.workspaceCount}`,
      `${paint('filesystem', A.bold)}   virtualized · never touches your device`,
      `${paint('network', A.bold)}      simulated · egress disabled`,
      `${paint('host access', A.bold)}  none`,
      `${paint('collab', A.bold)}       ${collab.getSnapshot().status} · ${collab.serverUrl}`,
      '',
      paint('✓ The shell cannot read, write, or execute anything outside this workspace.', A.brightGreen),
      '',
    ]
    return { stdout: lines.join('\n') }
  },
}

const theme: Command = {
  name: 'theme',
  usage: 'theme [list|aurora|sonoma|reef|dusk|graphite]',
  description: 'Change or list desktop wallpapers',
  group: 'Desktop',
  run: (ctx) => {
    const value = ctx.args[0]
    const state = useOS.getState()
    if (!value || value === 'list') {
      return {
        stdout: WALLPAPERS.map((w) => `${state.settings.wallpaper === w.id ? paint('●', A.brightGreen) : '○'} ${paint(w.id.padEnd(10), A.brightCyan)} ${paint(w.hint, A.gray)}`).join('\n') + '\n',
      }
    }
    if (!WALLPAPERS.some((w) => w.id === value)) return { stderr: `theme: unknown wallpaper '${value}'\n`, code: 1 }
    state.updateSettings({ wallpaper: value as never })
    return { stdout: `Wallpaper set to ${paint(value, A.accent)}\n` }
  },
}

const accent: Command = {
  name: 'accent',
  usage: 'accent [list|blue|purple|pink|green|orange|graphite]',
  description: 'Change the system accent color',
  group: 'Desktop',
  run: (ctx) => {
    const value = ctx.args[0]
    const state = useOS.getState()
    if (!value || value === 'list') {
      return {
        stdout: ACCENTS.map((a) => `${state.settings.accent === a.id ? paint('●', A.brightGreen) : '○'} ${a.name.toLowerCase().padEnd(10)} ${a.color}`).join('\n') + '\n',
      }
    }
    if (!ACCENTS.some((a) => a.id === value)) return { stderr: `accent: unknown accent '${value}'\n`, code: 1 }
    state.updateSettings({ accent: value as never })
    return { stdout: `Accent set to ${paint(value, A.accent)}\n` }
  },
}

const appearance: Command = {
  name: 'appearance',
  usage: 'appearance [dark|light]',
  description: 'Switch between dark and light appearance',
  group: 'Desktop',
  run: (ctx) => {
    const state = useOS.getState()
    const value = ctx.args[0]
    if (value !== 'dark' && value !== 'light') return { stderr: 'appearance: use dark or light\n', code: 1 }
    state.updateSettings({ appearance: value })
    return { stdout: `Appearance: ${value}\n` }
  },
}

const notifyCmd: Command = {
  name: 'notify',
  usage: 'notify message…',
  description: 'Send a desktop notification',
  group: 'Desktop',
  run: (ctx) => {
    const message = ctx.args.join(' ')
    if (!message) return { stderr: 'notify: missing message\n', code: 1 }
    ctx.notify('Disrupt', message)
    return { stdout: paint('Notification sent\n', A.gray) }
  },
}

const workspace: Command = {
  name: 'workspace',
  usage: 'workspace [ls|switch n|new]',
  description: 'Manage connected workspaces',
  group: 'Collaboration',
  run: (ctx) => {
    const state = useOS.getState()
    const sub = ctx.args[0] ?? 'ls'
    const online = collab.getSnapshot().collaborators
    if (sub === 'ls' || sub === 'list') {
      const lines = [paint('ID  NAME               CONTAINER     PEERS', A.bold)]
      for (let i = 1; i <= state.settings.workspaceCount; i++) {
        const peers = online.filter((c) => c.workspace === i).length
        lines.push(
          `${state.workspace === i ? paint('*', A.brightGreen) : ' '}${i}   Workspace ${i}      lumen-ws${i}    ${peers} ${peers ? paint('●', A.brightGreen) : paint('○', A.gray)}`,
        )
      }
      return { stdout: lines.join('\n') + '\n' }
    }
    if (sub === 'switch') {
      const target = Number(ctx.args[1])
      if (!target || target < 1 || target > state.settings.workspaceCount) {
        return { stderr: `workspace: no workspace ${ctx.args[1]}\n`, code: 1 }
      }
      state.setWorkspace(target)
      return { stdout: `Switched to workspace ${target} — this terminal now lives there.\n` }
    }
    if (sub === 'new') {
      if (state.settings.workspaceCount >= 4) return { stderr: 'workspace: limit reached (4)\n', code: 1 }
      state.setWorkspaceCount(state.settings.workspaceCount + 1)
      return { stdout: `Created workspace ${state.settings.workspaceCount} · connected\n` }
    }
    return { stderr: 'usage: workspace [ls|switch n|new]\n', code: 1 }
  },
}

const sudo: Command = {
  name: 'sudo',
  usage: 'sudo command…',
  description: 'Run a command as sandbox root',
  group: 'Sandbox',
  run: async (ctx) => {
    if (!ctx.args.length) return { stderr: 'usage: sudo command\n', code: 1 }
    if (!ctx.session.authenticated) {
      const password = await ctx.prompt({
        title: 'Authenticate as root',
        body: 'Demo sandbox: any password is accepted. This grants root inside the workspace container only — never the host.',
        placeholder: 'Sandbox password',
      })
      if (password === null) return { stderr: 'sudo: authentication cancelled\n', code: 1 }
      ctx.session.authenticated = true
      ctx.notify('Root session started', 'Sandbox root is active until this terminal closes.')
    }
    const nestedCommand = ctx.raw.replace(/^\s*sudo(?:\s+|$)/, '')
    const result = await ctx.run(nestedCommand || ctx.args.join(' '))
    return { stdout: result.stdout, stderr: result.stderr, code: result.code }
  },
}

const apt: Command = {
  name: 'apt',
  usage: 'apt [list|search|install|remove|update] [package]',
  description: 'Virtual package manager',
  group: 'Sandbox',
  run: (ctx) => {
    const state = useOS.getState()
    const sub = ctx.args[0] ?? 'list'
    const packages = state.system.packages
    if (sub === 'list') {
      const lines = [paint('Package          Version     Status      Description', A.bold)]
      for (const [name, pkg] of Object.entries(packages).sort(([a], [b]) => a.localeCompare(b))) {
        lines.push(
          `${name.padEnd(16)} ${pkg.version.padEnd(11)} ${pkg.installed ? paint('installed', A.brightGreen) : paint('available', A.gray)}  ${paint(pkg.description, A.gray)}`,
        )
      }
      return { stdout: lines.join('\n') + '\n' }
    }
    if (sub === 'search') {
      const term = (ctx.args[1] ?? '').toLowerCase()
      const found = Object.entries(packages).filter(([name, pkg]) => name.includes(term) || pkg.description.toLowerCase().includes(term))
      if (!found.length) return { stdout: 'No packages found.\n' }
      return { stdout: found.map(([name, pkg]) => `${paint(name, A.brightYellow)} — ${pkg.description}`).join('\n') + '\n' }
    }
    if (sub === 'update') {
      return {
        stdout: paint('Hit:1 https://packages.lumen.local stable InRelease\nGet:2 https://packages.lumen.local sandbox/main amd64 Packages\nFetched 214 kB in 0s (1.2 MB/s)\nReading package lists… Done\n', A.gray),
      }
    }
    if (sub === 'install' || sub === 'remove') {
      if (!ctx.session.authenticated) return { stderr: 'E: Permission denied. Try: sudo apt install <package>\n', code: 1 }
      const name = ctx.args[1]
      if (!name) return { stderr: `apt: missing package name\n`, code: 1 }
      const pkg = packages[name]
      if (!pkg) return { stderr: `E: Unable to locate package ${name}\n`, code: 1 }
      const install = sub === 'install'
      if (pkg.installed === install) {
        return { stdout: install ? `${name} is already the newest version (${pkg.version}).\n` : `Package '${name}' is not installed.\n` }
      }
      state.setPackageInstalled(name, install)
      return {
        stdout: install
          ? `Reading package lists… Done\nBuilding dependency tree… Done\nSetting up ${paint(name, A.brightCyan)} (${pkg.version})…\n${paint(`✓ ${name} installed`, A.brightGreen)}\n`
          : `Removing ${name} (${pkg.version})…\n${paint(`✓ ${name} removed`, A.yellow)}\n`,
      }
    }
    return { stderr: 'usage: apt [list|search|install|remove|update] [package]\n', code: 1 }
  },
}

const systemctl: Command = {
  name: 'systemctl',
  usage: 'systemctl [status|start|stop|restart|list] [service]',
  description: 'Control sandbox services',
  group: 'Sandbox',
  run: (ctx) => {
    const state = useOS.getState()
    const services = state.system.services
    const sub = ctx.args[0] ?? 'list'
    if (sub === 'list') {
      return {
        stdout: Object.entries(services).map(([name, s]) => `${statusDot(s.status)} ${paint(name.padEnd(20), A.brightCyan)} ${s.status}  ${paint(s.description, A.gray)}`).join('\n') + '\n',
      }
    }
    const name = ctx.args[1]
    if (!name) return { stderr: `systemctl: missing service name\n`, code: 1 }
    const service = services[name]
    if (!service) return { stderr: `Unit ${name}.service could not be found.\n`, code: 1 }
    if (sub === 'status') {
      return {
        stdout: [
          `${paint('●', service.status === 'running' ? A.brightGreen : A.gray)} ${name}.service - ${service.description}`,
          `     Loaded: loaded (/usr/lib/systemd/system/${name}.service; enabled; vendor preset: enabled)`,
          `     Active: ${service.status === 'running' ? paint('active (running)', A.brightGreen) : paint(service.status, A.gray)}${service.pid ? ` since ${new Date(Date.now() - 1000 * 60 * 12).toLocaleTimeString()}` : ''}`,
          service.pid ? `   Main PID: ${service.pid} (${name})` : '',
          '',
        ].join('\n'),
      }
    }
    if (sub === 'start') {
      if (service.status === 'running') return { stdout: `Service ${name} is already running.\n` }
      state.setService(name, { status: 'running', pid: Math.floor(2000 + Math.random() * 5000) })
      return { stdout: `${paint('●', A.brightGreen)} Started ${name}.service\n` }
    }
    if (sub === 'stop') {
      state.setService(name, { status: 'stopped', pid: undefined })
      return { stdout: `${paint('○', A.gray)} Stopped ${name}.service\n` }
    }
    if (sub === 'restart') {
      state.setService(name, { status: 'running', pid: Math.floor(2000 + Math.random() * 5000) })
      return { stdout: `${paint('●', A.brightGreen)} Restarted ${name}.service\n` }
    }
    return { stderr: 'usage: systemctl [status|start|stop|restart|list] [service]\n', code: 1 }
  },
}

const journalctl: Command = {
  name: 'journalctl',
  usage: 'journalctl',
  description: 'View sandbox system logs',
  group: 'Sandbox',
  run: () => {
    const state = useOS.getState()
    return { stdout: state.system.logs.map((line) => paint(line, A.gray)).join('\n') + '\n' }
  },
}

const docker: Command = {
  name: 'docker',
  usage: 'docker [ps|images|run|stop|start|rm|logs]',
  description: 'Manage virtual workspace containers',
  group: 'Sandbox',
  run: (ctx) => {
    const state = useOS.getState()
    const dockerService = state.system.services.docker
    const sub = ctx.args[0] ?? 'ps'
    if (!dockerService || dockerService.status !== 'running') {
      return { stderr: 'Cannot connect to the Docker daemon. Is docker running? (systemctl start docker)\n', code: 1 }
    }
    const all = ctx.args.includes('-a')
    if (sub === 'ps') {
      const rows = state.system.containers.filter((c) => all || c.status === 'running')
      const lines = [paint('CONTAINER ID   IMAGE                 STATUS      NAME                 WORKSPACE', A.bold)]
      for (const c of rows) {
        lines.push(
          `${paint(c.id.slice(0, 12).padEnd(14), A.brightCyan)} ${c.image.padEnd(21)} ${(c.status === 'running' ? paint('Up', A.brightGreen) : paint('Exited', A.gray)).padEnd(19)} ${c.name.padEnd(20)} ws${c.workspace}`,
        )
      }
      if (!rows.length) lines.push(paint('No containers. Try: docker run lumen/runtime:1.4 --name demo', A.gray))
      return { stdout: lines.join('\n') + '\n' }
    }
    if (sub === 'images') {
      return {
        stdout: [
          paint('REPOSITORY         TAG       IMAGE ID       SIZE', A.bold),
          'lumen/runtime      1.4       b71c9a4e2d10   42MB',
          'lumen/tools        latest    0a9de7712c33   86MB',
          'nginx              alpine    c6130fb9e091   23MB',
          '',
        ].join('\n'),
      }
    }
    if (sub === 'run') {
      const image = ctx.args[1] ?? 'lumen/runtime:1.4'
      if (image.startsWith('-')) return { stderr: 'usage: docker run <image> [--name name]\n', code: 1 }
      let name = `workspace-${ctx.host.workspace}-${Math.random().toString(36).slice(2, 6)}`
      const nameIndex = ctx.args.indexOf('--name')
      if (nameIndex !== -1 && ctx.args[nameIndex + 1]) name = ctx.args[nameIndex + 1]
      if (state.system.containers.some((c) => c.name === name)) return { stderr: `Conflict. The container name "/${name}" is already in use.\n`, code: 1 }
      const id = Array.from({ length: 12 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
      state.addContainer({ id, name, image, status: 'running', workspace: ctx.host.workspace, createdAt: Date.now() })
      state.addLog(`[docker] started container ${name} (${image}) in ws${ctx.host.workspace}`)
      return { stdout: `${paint(id, A.brightCyan)}\n` }
    }
    if (sub === 'stop' || sub === 'start' || sub === 'rm') {
      const target = ctx.args[1]
      if (!target) return { stderr: `docker: missing container\n`, code: 1 }
      const container = state.system.containers.find((c) => c.name === target || c.id.startsWith(target))
      if (!container) return { stderr: `Error: No such container: ${target}\n`, code: 1 }
      if (sub === 'rm') {
        if (container.status === 'running') return { stderr: `Error: cannot remove running container ${container.name}. Stop it first.\n`, code: 1 }
        state.removeContainer(container.id)
        return { stdout: `${container.name}\n` }
      }
      state.updateContainer(container.id, { status: sub === 'stop' ? 'stopped' : 'running' })
      return { stdout: `${container.name}\n` }
    }
    if (sub === 'logs') {
      const target = ctx.args[1]
      const container = state.system.containers.find((c) => c.name === target || c.id.startsWith(target ?? ''))
      if (!container) return { stderr: `Error: No such container: ${target}\n`, code: 1 }
      return {
        stdout: [
          paint(`[${container.name}] lumen runtime starting…`, A.gray),
          paint(`[${container.name}] mounted /home/lumen from ws${container.workspace}`, A.gray),
          paint(`[${container.name}] collaboration channel ws${container.workspace}`, A.gray),
          paint(`[${container.name}] ready`, A.brightGreen),
          '',
        ].join('\n'),
      }
    }
    if (sub === 'exec') {
      return { stdout: paint('Attach to a container from the desktop Terminal app — sandboxed TTY is browser-only.\n', A.gray) }
    }
    return { stderr: 'usage: docker [ps|images|run|stop|start|rm|logs]\n', code: 1 }
  },
}

const treeOfWidth = terminalWidth
const homeOf = () => HOME

export const systemCommands: Command[] = [
  whoami,
  hostname,
  id,
  uname,
  date,
  uptime,
  env,
  exportCmd,
  alias,
  unalias,
  history,
  clear,
  exit,
  help,
  man,
  neofetch,
  ps,
  top,
  kill,
  df,
  free,
  mount,
  sandbox,
  theme,
  accent,
  appearance,
  notifyCmd,
  workspace,
  sudo,
  apt,
  systemctl,
  journalctl,
  docker,
]

export const systemHelpers = { userHost, treeOfWidth, homeOf }
