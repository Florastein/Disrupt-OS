import type { FsNode, Settings, SystemState } from './types'
import { createDir, createFile } from './fs'

function artSvg(prefix: string, title: string, colors: string[], variant: number): string {
  const [a, b, c] = colors
  const blobs = [
    `<ellipse cx="240" cy="180" rx="260" ry="200" fill="${a}" opacity=".85"/>`,
    `<ellipse cx="620" cy="420" rx="300" ry="240" fill="${b}" opacity=".7"/>`,
    `<ellipse cx="420" cy="300" rx="180" ry="160" fill="${c}" opacity=".55"/>`,
  ]
  if (variant % 2 === 1) blobs.push(`<path d="M0 430 C 180 360, 300 520, 480 440 S 760 360, 800 430 L800 600 L0 600Z" fill="#05060a" opacity=".55"/>`)
  else blobs.push(`<circle cx="400" cy="300" r="210" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="1.2"/>`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
  <defs>
    <linearGradient id="${prefix}-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#070912"/><stop offset="1" stop-color="#101528"/>
    </linearGradient>
    <filter id="${prefix}-blur" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="90"/>
    </filter>
    <linearGradient id="${prefix}-veil" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="rgba(255,255,255,.22)"/><stop offset="1" stop-color="rgba(255,255,255,0)"/>
    </linearGradient>
  </defs>
  <rect width="800" height="600" fill="url(#${prefix}-bg)"/>
  <g filter="url(#${prefix}-blur)">${blobs.join('')}</g>
  <rect x="0" y="0" width="800" height="600" fill="url(#${prefix}-veil)" opacity=".18"/>
  <g fill="rgba(255,255,255,.5)" font-family="-apple-system, Segoe UI, sans-serif">
    <text x="48" y="548" font-size="14" letter-spacing="6">DISRUPT GALLERY</text>
    <text x="48" y="520" font-size="26" font-weight="600" fill="rgba(255,255,255,.92)">${title}</text>
  </g>
  <rect x=".5" y=".5" width="799" height="599" fill="none" stroke="rgba(255,255,255,.12)"/>
</svg>`
}

const ARTWORKS: Array<{ file: string; title: string; colors: string[]; variant: number }> = [
  { file: 'Aurora Drift.svg', title: 'Aurora Drift', colors: ['#2f7bff', '#8b5cf6', '#22d3ee'], variant: 0 },
  { file: 'Coral Signal.svg', title: 'Coral Signal', colors: ['#fb7185', '#f59e0b', '#f97316'], variant: 1 },
  { file: 'Deep Reef.svg', title: 'Deep Reef', colors: ['#0ea5e9', '#14b8a6', '#3b82f6'], variant: 0 },
  { file: 'Graphite Bloom.svg', title: 'Graphite Bloom', colors: ['#64748b', '#94a3b8', '#38bdf8'], variant: 1 },
  { file: 'Ultraviolet.svg', title: 'Ultraviolet', colors: ['#a855f7', '#6366f1', '#ec4899'], variant: 0 },
  { file: 'Solar Tide.svg', title: 'Solar Tide', colors: ['#f97316', '#ef4444', '#eab308'], variant: 1 },
]

const README = `# Welcome to Disrupt OS

Disrupt is a desktop operating system that lives in your browser. It pairs a
liquid-glass interface with a sandboxed Linux-style environment, so you can
explore files, run commands, and work with other people in real time — without
installing anything.

## Things to try

1. Open **Terminal** and run \`neofetch\`, \`ls -la\`, \`tree\`, or \`help\`.
2. Open **Shared Notes** in two browser tabs to watch live collaboration.
3. Use **Mission Control** (top bar) to move between connected workspaces.
4. Drag a window to a screen edge to tile it; use ⌘K / Ctrl+K for Spotlight.
5. Visit **Settings → Appearance** to tune the liquid glass.

## Architecture

- Every workspace is an isolated virtual container with its own filesystem.
- The terminal is a modular command runtime: no host access, ever.
- Documents and presence sync with Yjs over WebSocket + local broadcast.

> Disrupt is a demonstration OS. Commands operate on an in-browser virtual
> machine. Nothing you type can reach your real computer.
`

const ROADMAP = `# Disrupt roadmap

- [x] Liquid glass design language
- [x] Window manager with edge tiling and Mission Control
- [x] Sandboxed modular shell
- [x] Real-time collaboration with presence
- [ ] GPU-accelerated app runtime (WebGPU)
- [ ] Encrypted workspace snapshots
- [ ] Plugin SDK for third-party desktop apps

Design principle: **clarity over chrome**. Every surface should recede until
you need it, then respond with weight, light, and motion.
`

const DESIGN_NOTES = `# Interaction notes

## Glass
Use three layers: tint, blur, and specular edge. Never exceed a single 1px
inner highlight — the eye reads more as noise.

## Motion
Springs, not durations, for anything the hand drives. Never animate what the
eye is reading. Respect reduced motion at the OS level.

## Focus
One active window. Inactive windows lose saturation before they lose contrast.

## Commands
The shell is a power surface: fast, legible, forgiving. Destructive commands
must confirm, and every action must be reversible where possible.
`

const BASHRC = `# ~/.bashrc — Disrupt sandbox defaults
export PS1="\\u@\\h:\\w$ "
export EDITOR=editor
alias ll='ls -la'
alias la='ls -a'
alias gs='git status'
alias ..='cd ..'
alias ws='workspace'
alias cls='clear'
# Sandbox note: this shell runs in a virtual container.
`

const MOTD = `
  ██╗     ██╗   ██╗███╗   ███╗███████╗███╗   ██╗
  ██║     ██║   ██║████╗ ████║██╔════╝████╗  ██║
  ██║     ██║   ██║██╔████╔██║█████╗  ██╔██╗ ██║
  ██║     ██║   ██║██║╚██╔╝██║██╔══╝  ██║╚██╗██║
  ███████╗╚██████╔╝██║ ╚═╝ ██║███████╗██║ ╚████║
  ╚══════╝ ╚═════╝ ╚═╝     ╚═╝╚══════╝╚═╝  ╚═══╝

  Welcome to Disrupt OS · sandboxed workspace
  Type "help" for commands · "neofetch" for system info
`

function buildWorkspaceFs(workspace: number): FsNode {
  const now = Date.now()
  const pictures: Record<string, FsNode> = {}
  for (const art of ARTWORKS) {
    pictures[art.file] = createFile(art.file, artSvg(`w${workspace}-${art.variant}-${art.file.length}`, art.title, art.colors, art.variant), 'image/svg+xml')
  }

  const home = createDir('lumen', {
    'README.md': createFile('README.md', README, 'text/markdown'),
    Documents: createDir('Documents', {
      'roadmap.md': createFile('roadmap.md', ROADMAP, 'text/markdown'),
      'design-notes.md': createFile('design-notes.md', DESIGN_NOTES, 'text/markdown'),
    }),
    Projects: createDir('Projects', {
      'hello.sh': createFile('hello.sh', '#!/bin/sh\n# A tiny sandbox program\necho "Hello from workspace ' + workspace + '"\nuname -a\nwhoami\n', 'text/x-shellscript', '-rwxr-xr-x'),
      'sandbox.md': createFile('sandbox.md', '# Sandbox\n\nThis workspace is isolated. Files, services, and containers you create here stay inside workspace ' + workspace + '.\n', 'text/markdown'),
    }),
    Pictures: createDir('Pictures', pictures),
    Downloads: createDir('Downloads', {}),
    Desktop: createDir('Desktop', {}),
    '.Trash': createDir('.Trash', {}),
    '.bashrc': createFile('.bashrc', BASHRC, 'text/plain', '-rw-r--r--'),
    '.profile': createFile('.profile', '# Disrupt shell profile\nexport LANG=en_US.UTF-8\nexport TERM=lumen-256color\n', 'text/plain'),
  })

  const etc = createDir('etc', {
    'os-release': createFile(
      'os-release',
      'NAME="Disrupt OS"\nVERSION="1.0 (Liquid)"\nID=lumen\nID_LIKE=arch\nPRETTY_NAME="Disrupt OS 1.0 (Liquid)"\nHOME_URL="https://lumen.local"\n',
      'text/plain',
    ),
    motd: createFile('motd', MOTD, 'text/plain'),
    hosts: createFile('hosts', '127.0.0.1\tlocalhost\n10.42.0.2\tlumen\n10.42.0.1\thost.lumen\n', 'text/plain'),
    'workspace.json': createFile(
      'workspace.json',
      JSON.stringify({ id: workspace, name: `Workspace ${workspace}`, isolation: 'container', runtime: 'lumen-wasm/1.4' }, null, 2),
      'application/json',
    ),
  })

  const varLog = createDir('log', {
    'system.log': createFile(
      'system.log',
      `[boot] lumen kernel 1.0.0-liquid ready (${new Date(now).toISOString()})\n[boot] mounting workspace ${workspace} as isolated container\n[boot] liquid compositor online\n[collab] realtime transport listening\n`,
      'text/plain',
    ),
    'collab.log': createFile('collab.log', `[collab] workspace ${workspace} channel initialized\n[collab] awaiting peers\n`, 'text/plain'),
  })

  const usrShare = createDir('lumen', {
    'credits.txt': createFile(
      'credits.txt',
      'Disrupt OS 1.0 "Liquid"\nA browser-native desktop built with React, Yjs, and far too much CSS.\n\nDesign language: liquid glass, inspired by the clarity of macOS and the\ncomposability of the Linux desktop.\n',
      'text/plain',
    ),
    'shortcuts.md': createFile(
      'shortcuts.md',
      '# Shortcuts\n\n| Action | Keys |\n| --- | --- |\n| Spotlight | ⌘K / Ctrl+K |\n| Close window | ⌘W / Ctrl+W |\n| Minimize | ⌘M / Ctrl+M |\n| Snap left / right | Ctrl+Alt+← / → |\n| Maximize | Ctrl+Alt+↑ |\n| Mission Control | F3 / Ctrl+↑ |\n| Workspace 1–4 | Ctrl+1…4 |\n| Lock screen | Ctrl+⌘Q |\n',
      'text/markdown',
    ),
  })

  return createDir('', {
    home: createDir('home', { lumen: home }),
    etc,
    var: createDir('var', { log: varLog }),
    usr: createDir('usr', { share: usrShare }),
    opt: createDir('opt', { lumen: createDir('lumen', { 'runtime.txt': createFile('runtime.txt', 'lumen-runtime 1.4 · wasm sandbox\n', 'text/plain') }) }),
    tmp: createDir('tmp', { '.keep': createFile('.keep', '') }),
    root: createDir('root', {}),
  })
}

export function seedFilesystems(count: number): Record<number, FsNode> {
  const out: Record<number, FsNode> = {}
  for (let i = 1; i <= Math.max(count, 1); i++) out[i] = buildWorkspaceFs(i)
  return out
}

export const DEFAULT_SETTINGS: Settings = {
  displayName: 'Guest',
  userColor: '#0a84ff',
  accent: 'blue',
  wallpaper: 'aurora',
  appearance: 'dark',
  glassIntensity: 68,
  reduceTransparency: false,
  reduceMotion: false,
  dockSize: 52,
  dockMagnify: true,
  showWidgets: true,
  confirmDestructive: true,
  terminalFontSize: 13,
  workspaceCount: 3,
  dnd: false,
  wifi: true,
  bluetooth: true,
  brightness: 100,
  volume: 62,
}

export function seedSystem(): SystemState {
  return {
    services: {
      'lumen-compositor': { status: 'running', description: 'Liquid glass window compositor', pid: 401 },
      'collab-transport': { status: 'running', description: 'Real-time collaboration transport', pid: 512 },
      'sandbox-runtime': { status: 'running', description: 'Isolated workspace runtime', pid: 624 },
      nginx: { status: 'stopped', description: 'Static web server' },
      sshd: { status: 'stopped', description: 'Sandboxed shell daemon' },
      docker: { status: 'running', description: 'Container engine (virtual)', pid: 780 },
    },
    packages: {
      coreutils: { version: '9.4', installed: true, description: 'Core UNIX utilities' },
      curl: { version: '8.8.0', installed: true, description: 'Transfer data from URLs' },
      git: { version: '2.46.0', installed: true, description: 'Distributed version control' },
      htop: { version: '3.3.0', installed: true, description: 'Interactive process viewer' },
      neofetch: { version: '7.1.0', installed: true, description: 'System information tool' },
      nodejs: { version: '22.9.0', installed: true, description: 'JavaScript runtime' },
      python3: { version: '3.12.5', installed: true, description: 'Python interpreter' },
      vim: { version: '9.1', installed: false, description: 'Modal text editor' },
      nginx: { version: '1.27.0', installed: false, description: 'High performance web server' },
      postgresql: { version: '16.3', installed: false, description: 'Relational database' },
    },
    containers: [
      {
        id: 'a91f2c7b4e10',
        name: `workspace-1`,
        image: 'lumen/runtime:1.4',
        status: 'running',
        workspace: 1,
        createdAt: Date.now(),
      },
    ],
    logs: [
      '[boot] lumen kernel 1.0.0-liquid ready',
      '[boot] liquid compositor online',
      '[collab] realtime transport listening on :1234',
    ],
  }
}
