import type { LucideIcon } from 'lucide-react'

export type AppId =
  | 'files'
  | 'terminal'
  | 'notes'
  | 'chat'
  | 'calculator'
  | 'gallery'
  | 'settings'
  | 'editor'
  | 'preview'
  | 'welcome'
  | 'about'

export type WorkspaceId = 1 | 2 | 3 | 4

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface WindowState {
  id: string
  appId: AppId
  title: string
  x: number
  y: number
  w: number
  h: number
  z: number
  minimized: boolean
  maximized: boolean
  prevRect: Rect | null
  workspace: number
  props: Record<string, unknown>
  createdAt: number
}

export type WallpaperId = 'aurora' | 'sonoma' | 'graphite' | 'dusk' | 'reef'
export type AccentId = 'blue' | 'purple' | 'pink' | 'green' | 'orange' | 'graphite'

export interface Settings {
  displayName: string
  userColor: string
  accent: AccentId
  wallpaper: WallpaperId
  appearance: 'dark' | 'light'
  glassIntensity: number
  reduceTransparency: boolean
  reduceMotion: boolean
  dockSize: number
  dockMagnify: boolean
  showWidgets: boolean
  confirmDestructive: boolean
  terminalFontSize: number
  workspaceCount: number
  dnd: boolean
  wifi: boolean
  bluetooth: boolean
  brightness: number
  volume: number
}

export interface PasswordCredential {
  algorithm: 'PBKDF2-SHA-256'
  iterations: number
  salt: string
  hash: string
}

export interface FsNode {
  id: string
  name: string
  type: 'dir' | 'file'
  children?: Record<string, FsNode>
  content?: string
  mime?: string
  created: number
  modified: number
  mode?: string
}

export interface ServiceState {
  status: 'running' | 'stopped' | 'failed'
  description: string
  pid?: number
}

export interface PackageState {
  version: string
  installed: boolean
  description: string
}

export interface ContainerState {
  id: string
  name: string
  image: string
  status: 'running' | 'stopped'
  workspace: number
  createdAt: number
}

export interface SystemState {
  services: Record<string, ServiceState>
  packages: Record<string, PackageState>
  containers: ContainerState[]
  logs: string[]
}

export interface Notice {
  id: string
  title: string
  body?: string
  appId?: AppId
  time: number
  read: boolean
}

export type SnapZone = 'left' | 'right' | 'top' | 'bottomleft' | 'bottomright'

export interface DialogButton {
  label: string
  value: string | boolean | null
  variant?: 'primary' | 'danger' | 'default'
}

export interface DialogState {
  kind: 'confirm' | 'prompt'
  title: string
  body?: string
  placeholder?: string
  initialValue?: string
  buttons: DialogButton[]
  destructive?: boolean
}

export type OverlayKey = 'spotlight' | 'controlCenter' | 'missionControl' | 'notificationCenter' | 'collaborators'

export interface Collaborator {
  id: number
  name: string
  color: string
  workspace: number
  app: string
  typing: boolean
  joinedAt: number
}

export interface ChatMessage {
  id: string
  author: string
  color: string
  text: string
  at: number
}

export interface NoteEdit {
  id: string
  author: string
  color: string
  clientId: number
  at: number
  line: number
  added: string
  removed: string
}

export interface AppMeta {
  id: AppId
  name: string
  tagline: string
  icon: LucideIcon
  iconSrc?: string
  tile: string
  defaultSize: [number, number]
  minSize: [number, number]
  singleton: boolean
  dock: boolean
  keywords: string[]
}
