import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { APPS } from '../system/apps'
import type { AppId } from '../system/types'

export function appTileStyle(appId: AppId): CSSProperties {
  return { background: APPS[appId].tile }
}

export function AppTile({
  appId,
  size = 34,
  radius,
  className = '',
}: {
  appId: AppId
  size?: number
  radius?: number
  className?: string
}) {
  const app = APPS[appId]
  const Icon = app.icon
  return (
    <span
      className={`app-tile ${app.iconSrc ? 'app-tile-image-only' : ''} ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size * 0.26),
        background: app.iconSrc ? 'transparent' : app.tile,
      }}
      aria-hidden
    >
      {app.iconSrc ? <img className="app-tile-image" src={app.iconSrc} alt="" /> : <Icon />}
    </span>
  )
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2)
  return `${parts[0][0]}${parts[parts.length - 1][0]}`
}

export function darken(hex: string, amount = 0.35): string {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const num = parseInt(full, 16)
  const r = Math.round(((num >> 16) & 255) * (1 - amount))
  const g = Math.round(((num >> 8) & 255) * (1 - amount))
  const b = Math.round((num & 255) * (1 - amount))
  return `rgb(${r}, ${g}, ${b})`
}

export function Avatar({
  name,
  color,
  size = 22,
  className = '',
}: {
  name: string
  color: string
  size?: number
  className?: string
}) {
  return (
    <span
      className={`avatar ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.4)),
        background: `linear-gradient(155deg, ${color}, ${darken(color, 0.4)})`,
      }}
      title={name}
    >
      {initialsOf(name)}
    </span>
  )
}

export function handleSpecular(event: ReactPointerEvent<HTMLElement>) {
  const el = event.currentTarget
  const rect = el.getBoundingClientRect()
  el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
  el.style.setProperty('--my', `${event.clientY - rect.top}px`)
}

export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent)
}

export function modKey(): string {
  return isMac() ? '⌘' : 'Ctrl'
}

export function formatTime(date = new Date()): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function formatTimeShort(date = new Date()): string {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function formatDateLong(date = new Date()): string {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
}

export function formatDateShort(date = new Date()): string {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

export function relativeTime(timestamp: number, now = Date.now()): string {
  const diff = Math.max(0, now - timestamp)
  if (diff < 45_000) return 'now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`
  return `${Math.floor(diff / 86_400_000)}d`
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

export const APP_GRADIENTS: Record<string, string> = {
  folder: 'linear-gradient(155deg, #63b3ff, #0a84ff)',
  trash: 'linear-gradient(155deg, rgba(255,255,255,.24), rgba(255,255,255,.08))',
  text: 'linear-gradient(155deg, #ffe27a, #ffb800)',
  image: 'linear-gradient(155deg, #f9a8ff, #bf5af2)',
  code: 'linear-gradient(155deg, #7dd3fc, #0ea5e9)',
  tour: 'linear-gradient(155deg, #67e8f9, #3b82f6 45%, #bf5af2)',
}
