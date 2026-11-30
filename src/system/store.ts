import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { APPS } from './apps'
import { HOME, getNode, removePath, renamePath } from './fs'
import { DEFAULT_SETTINGS, seedFilesystems, seedSystem } from './seed'
import { isPasswordCredential } from './password'
import type {
  AppId,
  ContainerState,
  DialogState,
  FsNode,
  Notice,
  OverlayKey,
  PasswordCredential,
  Rect,
  ServiceState,
  Settings,
  SnapZone,
  SystemState,
  WindowState,
} from './types'

export type DialogValue = string | boolean | null

interface OpenOptions {
  title?: string
  width?: number
  height?: number
  forceNew?: boolean
}

interface OSStore {
  booted: boolean
  locked: boolean
  bootDone: () => void
  unlock: () => void
  lock: () => void

  windows: WindowState[]
  activeId: string | null
  zTop: number
  workspace: number
  snapPreview: SnapZone | null
  openApp: (appId: AppId, props?: Record<string, unknown>, options?: OpenOptions) => string
  closeWindow: (id: string) => void
  closeAppWindows: (appId: AppId, workspace?: number) => void
  focusWindow: (id: string) => void
  minimizeWindow: (id: string) => void
  toggleMinimize: (id: string) => void
  toggleMaximize: (id: string) => void
  setWindowRect: (id: string, rect: Rect) => void
  setWindowTitle: (id: string, title: string) => void
  setWindowProps: (id: string, props: Record<string, unknown>) => void
  snapWindow: (id: string, zone: SnapZone) => void
  setSnapPreview: (zone: SnapZone | null) => void
  setWorkspace: (index: number) => void
  cycleWorkspace: (direction: 1 | -1) => void
  setWorkspaceCount: (count: number) => void

  overlay: OverlayKey | null
  setOverlay: (key: OverlayKey | null) => void
  toggleOverlay: (key: OverlayKey) => void

  notifications: Notice[]
  notify: (title: string, body?: string, appId?: AppId) => void
  dismissNotice: (id: string) => void
  clearNotices: () => void
  markAllRead: () => void

  dialog: DialogState | null
  dialogResolve: ((value: DialogValue) => void) | null
  confirm: (opts: { title: string; body?: string; confirmLabel?: string; cancelLabel?: string; destructive?: boolean }) => Promise<boolean>
  prompt: (opts: { title: string; body?: string; placeholder?: string; initialValue?: string; confirmLabel?: string }) => Promise<string | null>
  resolveDialog: (value: DialogValue) => void

  settings: Settings
  updateSettings: (partial: Partial<Settings>) => void

  filesystems: Record<number, FsNode>
  cwd: Record<number, string>
  updateFs: (workspace: number, mutate: (root: FsNode) => FsNode) => void
  setCwd: (workspace: number, path: string) => void
  resetWorkspace: (workspace: number) => void
  ensureWorkspaces: () => void
  trashNode: (workspace: number, path: string) => void
  renameNode: (workspace: number, from: string, to: string) => void
  deleteNode: (workspace: number, path: string) => void

  system: SystemState
  setService: (name: string, patch: Partial<ServiceState>) => void
  setPackageInstalled: (name: string, installed: boolean) => void
  addContainer: (container: ContainerState) => void
  updateContainer: (id: string, patch: Partial<ContainerState>) => void
  removeContainer: (id: string) => void
  addLog: (line: string) => void

  accountSetupComplete: boolean
  accountCredential: PasswordCredential | null
  finishAccountSetup: (displayName: string, credential: PasswordCredential | null) => void
  toured: boolean
  setToured: () => void
}

let windowSeq = 0
const uid = () => `win-${++windowSeq}-${Date.now().toString(36)}`

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const getNodeSafe = (root: FsNode | undefined, path: string) => (root ? getNode(root, path) : null)

function isFsNode(value: unknown): value is FsNode {
  if (!value || typeof value !== 'object') return false
  const node = value as Partial<FsNode>
  if (typeof node.id !== 'string' || typeof node.name !== 'string') return false
  if (node.type !== 'dir' && node.type !== 'file') return false
  if (!Number.isFinite(node.created) || !Number.isFinite(node.modified)) return false
  if (node.type === 'file') return node.content === undefined || typeof node.content === 'string'
  if (!node.children || typeof node.children !== 'object' || Array.isArray(node.children)) return false
  return Object.values(node.children).every(isFsNode)
}

export function workArea() {
  const top = 42
  const side = 12
  const bottom = 96
  const width = typeof window === 'undefined' ? 1440 : window.innerWidth
  const height = typeof window === 'undefined' ? 900 : window.innerHeight
  return { x: side, y: top, w: width - side * 2, h: Math.max(320, height - top - bottom) }
}

export function snapRect(zone: SnapZone): Rect {
  const area = workArea()
  const halfW = Math.round((area.w - 10) / 2)
  const halfH = Math.round((area.h - 10) / 2)
  const rects: Record<SnapZone, Rect> = {
    left: { x: area.x, y: area.y, w: halfW, h: area.h },
    right: { x: area.x + halfW + 10, y: area.y, w: halfW, h: area.h },
    top: { x: area.x, y: area.y, w: area.w, h: area.h },
    bottomleft: { x: area.x, y: area.y + halfH + 10, w: halfW, h: halfH },
    bottomright: { x: area.x + halfW + 10, y: area.y + halfH + 10, w: halfW, h: halfH },
  }
  return rects[zone]
}

export const useOS = create<OSStore>()(
  persist(
    (set, get) => ({
      booted: false,
      locked: true,
      bootDone: () => set({ booted: true }),
      unlock: () => set({ locked: false }),
      lock: () => set({ locked: true, overlay: null }),

      windows: [],
      activeId: null,
      zTop: 10,
      workspace: 1,
      snapPreview: null,

      openApp: (appId, props = {}, options = {}) => {
        const meta = APPS[appId]
        const state = get()
        if (meta.singleton && !options.forceNew) {
          const existing = state.windows.find((w) => w.appId === appId && w.workspace === state.workspace)
          if (existing) {
            const z = state.zTop + 1
            set({
              windows: state.windows.map((w) =>
                w.id === existing.id ? { ...w, minimized: false, z, props: { ...w.props, ...props } } : w,
              ),
              activeId: existing.id,
              zTop: z,
              overlay: null,
            })
            return existing.id
          }
        }
        const area = workArea()
        const [defaultW, defaultH] = meta.defaultSize
        const w = Math.min(options.width ?? defaultW, area.w - 24)
        const h = Math.min(options.height ?? defaultH, area.h - 24)
        const count = state.windows.filter((win) => win.workspace === state.workspace).length
        const offset = (count % 7) * 26
        const x = clamp(Math.round(area.x + (area.w - w) / 2 - 70 + offset), area.x + 8, area.x + area.w - w - 8)
        const y = clamp(Math.round(area.y + 18 + offset), area.y + 8, area.y + area.h - h - 8)
        const id = uid()
        const z = state.zTop + 1
        const win: WindowState = {
          id,
          appId,
          title: options.title ?? meta.name,
          x,
          y,
          w,
          h,
          z,
          minimized: false,
          maximized: false,
          prevRect: null,
          workspace: state.workspace,
          props,
          createdAt: Date.now(),
        }
        set({ windows: [...state.windows, win], activeId: id, zTop: z, overlay: null })
        return id
      },

      closeWindow: (id) => {
        const state = get()
        const remaining = state.windows.filter((w) => w.id !== id)
        const nextActive =
          state.activeId === id
            ? [...remaining].filter((w) => w.workspace === state.workspace && !w.minimized).sort((a, b) => b.z - a.z)[0]?.id ?? null
            : state.activeId
        set({ windows: remaining, activeId: nextActive })
      },

      closeAppWindows: (appId, workspace) => {
        const state = get()
        const ws = workspace ?? state.workspace
        const remaining = state.windows.filter((w) => !(w.appId === appId && w.workspace === ws))
        const activeStillExists = remaining.some((w) => w.id === state.activeId && w.workspace === state.workspace && !w.minimized)
        const nextActive = activeStillExists
          ? state.activeId
          : [...remaining].filter((w) => w.workspace === state.workspace && !w.minimized).sort((a, b) => b.z - a.z)[0]?.id ?? null
        set({ windows: remaining, activeId: nextActive })
      },

      focusWindow: (id) => {
        const state = get()
        const win = state.windows.find((w) => w.id === id)
        if (!win) return
        if (state.activeId === id && !win.minimized) return
        const z = state.zTop + 1
        set({
          windows: state.windows.map((w) => (w.id === id ? { ...w, minimized: false, z } : w)),
          activeId: id,
          zTop: z,
        })
      },

      minimizeWindow: (id) => {
        const state = get()
        const remaining = state.windows.filter((w) => w.workspace === state.workspace && !w.minimized && w.id !== id)
        const next = remaining.sort((a, b) => b.z - a.z)[0]?.id ?? null
        set({
          windows: state.windows.map((w) => (w.id === id ? { ...w, minimized: true } : w)),
          activeId: state.activeId === id ? next : state.activeId,
        })
      },

      toggleMinimize: (id) => {
        const win = get().windows.find((w) => w.id === id)
        if (!win) return
        if (win.minimized) get().focusWindow(id)
        else get().minimizeWindow(id)
      },

      toggleMaximize: (id) => {
        const state = get()
        const win = state.windows.find((w) => w.id === id)
        if (!win) return
        const area = workArea()
        if (win.maximized) {
          const prev = win.prevRect ?? { x: area.x + 60, y: area.y + 40, w: 900, h: 600 }
          set({
            windows: state.windows.map((w) => (w.id === id ? { ...w, maximized: false, ...prev, prevRect: null } : w)),
            activeId: id,
          })
        } else {
          set({
            windows: state.windows.map((w) =>
              w.id === id ? { ...w, maximized: true, prevRect: { x: win.x, y: win.y, w: win.w, h: win.h }, ...area } : w,
            ),
            activeId: id,
            zTop: state.zTop + 1,
          })
        }
      },

      setWindowRect: (id, rect) => {
        set({ windows: get().windows.map((w) => (w.id === id ? { ...w, ...rect } : w)) })
      },

      setWindowTitle: (id, title) => {
        set({ windows: get().windows.map((w) => (w.id === id && w.title !== title ? { ...w, title } : w)) })
      },

      setWindowProps: (id, props) => {
        set({ windows: get().windows.map((w) => (w.id === id ? { ...w, props: { ...w.props, ...props } } : w)) })
      },

      snapWindow: (id, zone) => {
        const state = get()
        const rect = snapRect(zone)
        set({
          windows: state.windows.map((w) =>
            w.id === id
              ? {
                  ...w,
                  ...rect,
                  maximized: zone === 'top',
                  prevRect: w.maximized ? w.prevRect : { x: w.x, y: w.y, w: w.w, h: w.h },
                }
              : w,
          ),
          activeId: id,
          snapPreview: null,
        })
      },

      setSnapPreview: (zone) => set({ snapPreview: zone }),

      setWorkspace: (index) => {
        const state = get()
        const target = clamp(index, 1, state.settings.workspaceCount)
        if (target === state.workspace) {
          set({ overlay: null })
          return
        }
        const top = [...state.windows]
          .filter((w) => w.workspace === target && !w.minimized)
          .sort((a, b) => b.z - a.z)[0]
        set({ workspace: target, activeId: top?.id ?? null, overlay: null, snapPreview: null })
      },

      cycleWorkspace: (direction) => {
        const state = get()
        const count = state.settings.workspaceCount
        const next = ((state.workspace - 1 + direction + count) % count) + 1
        state.setWorkspace(next)
      },

      setWorkspaceCount: (count) => {
        const state = get()
        const next = clamp(Math.round(count), 2, 4)
        get().updateSettings({ workspaceCount: next })
        const filesystems = { ...state.filesystems }
        const seeds = seedFilesystems(next)
        for (let i = 1; i <= next; i++) if (!filesystems[i]) filesystems[i] = seeds[i]
        set({ filesystems })
        if (state.workspace > next) get().setWorkspace(next)
      },

      overlay: null,
      setOverlay: (key) => set({ overlay: key }),
      toggleOverlay: (key) => set({ overlay: get().overlay === key ? null : key }),

      notifications: [],
      notify: (title, body, appId) => {
        const notice: Notice = {
          id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          body,
          appId,
          time: Date.now(),
          read: false,
        }
        set({ notifications: [notice, ...get().notifications].slice(0, 40) })
      },
      dismissNotice: (id) => set({ notifications: get().notifications.filter((n) => n.id !== id) }),
      clearNotices: () => set({ notifications: [] }),
      markAllRead: () => set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) }),

      dialog: null,
      dialogResolve: null,
      confirm: ({ title, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel', destructive }) => {
        return new Promise<boolean>((resolve) => {
          get().dialogResolve?.(null)
          set({
            dialog: {
              kind: 'confirm',
              title,
              body,
              destructive,
              buttons: [
                { label: cancelLabel, value: false, variant: 'default' },
                { label: confirmLabel, value: true, variant: destructive ? 'danger' : 'primary' },
              ],
            },
            dialogResolve: (value) => {
              resolve(Boolean(value))
              set({ dialog: null, dialogResolve: null })
            },
          })
        })
      },
      prompt: ({ title, body, placeholder, initialValue, confirmLabel = 'OK' }) => {
        return new Promise<string | null>((resolve) => {
          get().dialogResolve?.(null)
          set({
            dialog: {
              kind: 'prompt',
              title,
              body,
              placeholder,
              initialValue,
              buttons: [
                { label: 'Cancel', value: null, variant: 'default' },
                { label: confirmLabel, value: 'submit', variant: 'primary' },
              ],
            },
            dialogResolve: (value) => {
              const result = typeof value === 'string' ? value : null
              resolve(result)
              set({ dialog: null, dialogResolve: null })
            },
          })
        })
      },
      resolveDialog: (value) => {
        get().dialogResolve?.(value)
      },

      settings: { ...DEFAULT_SETTINGS },
      updateSettings: (partial) => set({ settings: { ...get().settings, ...partial } }),

      filesystems: seedFilesystems(DEFAULT_SETTINGS.workspaceCount),
      cwd: { 1: HOME, 2: HOME, 3: HOME, 4: HOME },
      updateFs: (workspace, mutate) => {
        const state = get()
        const current = state.filesystems[workspace] ?? seedFilesystems(1)[1]
        const next = mutate(current)
        if (next === current) return
        set({ filesystems: { ...state.filesystems, [workspace]: next } })
      },
      setCwd: (workspace, path) => set({ cwd: { ...get().cwd, [workspace]: path } }),
      resetWorkspace: (workspace) => {
        const state = get()
        const fresh = seedFilesystems(workspace)[workspace]
        set({
          filesystems: { ...state.filesystems, [workspace]: fresh },
          cwd: { ...state.cwd, [workspace]: HOME },
        })
      },
      ensureWorkspaces: () => {
        const state = get()
        const filesystems = { ...state.filesystems }
        const seeds = seedFilesystems(state.settings.workspaceCount)
        let changed = false
        for (let i = 1; i <= state.settings.workspaceCount; i++) {
          if (!filesystems[i]) {
            filesystems[i] = seeds[i]
            changed = true
          }
        }
        if (state.workspace > state.settings.workspaceCount) {
          set({ workspace: 1, activeId: null })
        }
        if (changed) set({ filesystems })
      },
      trashNode: (workspace, path) => {
        const state = get()
        const root = state.filesystems[workspace]
        if (!root) return
        try {
          const parts = path.split('/').filter(Boolean)
          const name = parts[parts.length - 1] ?? 'item'
          let target = `/home/lumen/.Trash/${name}`
          if (parts.slice(-2, -1)[0] === '.Trash') return
          const base = name.replace(/(\.[^.]+)?$/, '')
          const ext = name.slice(base.length)
          let n = 2
          while (getNodeSafe(get().filesystems[workspace], target)) {
            target = `/home/lumen/.Trash/${base} ${n}${ext}`
            n++
          }
          const next = renamePath(root, path, target)
          set({ filesystems: { ...get().filesystems, [workspace]: next } })
        } catch (error) {
          get().notify('Could not move to Trash', error instanceof Error ? error.message : String(error))
        }
      },
      renameNode: (workspace, from, to) => {
        const state = get()
        const root = state.filesystems[workspace]
        if (!root) return
        try {
          set({ filesystems: { ...state.filesystems, [workspace]: renamePath(root, from, to) } })
        } catch (error) {
          get().notify('Rename failed', error instanceof Error ? error.message : String(error))
        }
      },
      deleteNode: (workspace, path) => {
        const state = get()
        const root = state.filesystems[workspace]
        if (!root) return
        set({ filesystems: { ...state.filesystems, [workspace]: removePath(root, path) } })
      },

      system: seedSystem(),
      setService: (name, patch) => {
        const state = get()
        const existing = state.system.services[name]
        if (!existing) return
        set({
          system: {
            ...state.system,
            services: { ...state.system.services, [name]: { ...existing, ...patch } },
          },
        })
      },
      setPackageInstalled: (name, installed) => {
        const state = get()
        const existing = state.system.packages[name]
        if (!existing) return
        set({
          system: {
            ...state.system,
            packages: { ...state.system.packages, [name]: { ...existing, installed } },
          },
        })
      },
      addContainer: (container) => {
        const state = get()
        set({ system: { ...state.system, containers: [...state.system.containers, container] } })
      },
      updateContainer: (id, patch) => {
        const state = get()
        set({
          system: {
            ...state.system,
            containers: state.system.containers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          },
        })
      },
      removeContainer: (id) => {
        const state = get()
        set({ system: { ...state.system, containers: state.system.containers.filter((c) => c.id !== id) } })
      },
      addLog: (line) => {
        const state = get()
        set({ system: { ...state.system, logs: [...state.system.logs, line].slice(-200) } })
      },

      accountSetupComplete: false,
      accountCredential: null,
      finishAccountSetup: (displayName, credential) => {
        const name = displayName.trim().slice(0, 28) || 'Guest'
        set({
          settings: { ...get().settings, displayName: name },
          accountSetupComplete: true,
          accountCredential: credential,
          locked: true,
        })
      },
      toured: false,
      setToured: () => set({ toured: true }),
    }),
    {
      name: 'lumen-os-v1',
      version: 4,
      storage: createJSONStorage(() => localStorage),
      migrate: (persisted) => {
        const legacyData = persisted && typeof persisted === 'object' ? persisted as Record<string, unknown> : {}
        const accountSetupComplete = typeof legacyData.accountSetupComplete === 'boolean'
          ? legacyData.accountSetupComplete
          : Boolean(legacyData.toured)
        const data = legacyData as Partial<OSStore>
        const settings = data.settings && typeof data.settings === 'object'
          ? { ...DEFAULT_SETTINGS, ...data.settings }
          : { ...DEFAULT_SETTINGS }
        settings.workspaceCount = clamp(Math.round(Number(settings.workspaceCount) || 2), 2, 4)
        const seeds = seedFilesystems(4)
        const filesystems: Record<number, FsNode> = { ...seeds }
        if (data.filesystems && typeof data.filesystems === 'object') {
          for (const [key, root] of Object.entries(data.filesystems)) {
            const index = Number(key)
            if (Number.isInteger(index) && index >= 1 && index <= 4 && isFsNode(root)) filesystems[index] = root
          }
        }
        const workspace = clamp(Math.round(Number(data.workspace) || 1), 1, settings.workspaceCount)
        const cwd: Record<number, string> = { 1: HOME, 2: HOME, 3: HOME, 4: HOME }
        if (data.cwd && typeof data.cwd === 'object') {
          for (let index = 1; index <= 4; index++) {
            const candidate = (data.cwd as Record<number, unknown>)[index]
            if (typeof candidate === 'string' && getNode(filesystems[index], candidate)?.type === 'dir') cwd[index] = candidate
          }
        }
        const candidateSystem = data.system as Partial<SystemState> | undefined
        const system = candidateSystem && candidateSystem.services && candidateSystem.packages
          && Array.isArray(candidateSystem.containers) && Array.isArray(candidateSystem.logs)
          ? candidateSystem as SystemState
          : seedSystem()
        return {
          ...data,
          settings,
          filesystems,
          cwd,
          system,
          workspace,
          accountSetupComplete,
          accountCredential: isPasswordCredential(data.accountCredential) ? data.accountCredential : null,
          toured: Boolean(data.toured),
        }
      },
      partialize: (state) => ({
        settings: state.settings,
        filesystems: state.filesystems,
        cwd: state.cwd,
        system: state.system,
        workspace: state.workspace,
        accountSetupComplete: state.accountSetupComplete,
        accountCredential: state.accountCredential,
        toured: state.toured,
      }),
    },
  ),
)

export function currentFs(state: OSStore = useOS.getState()): FsNode {
  return state.filesystems[state.workspace] ?? seedFilesystems(1)[1]
}
