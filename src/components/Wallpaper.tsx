import type { CSSProperties } from 'react'
import type { WallpaperId } from '../system/types'

export function Wallpaper({ id }: { id: WallpaperId }) {
  return (
    <div className="wallpaper" data-wp={id} aria-hidden>
      <div className="wp-layer wp-layer-1" />
      <div className="wp-layer wp-layer-2" />
      <div className="wp-layer wp-layer-3" />
      <div className="wp-vignette" />
      <div className="wp-grain" />
    </div>
  )
}

export function WallpaperThumb({
  id,
  className = '',
  style,
}: {
  id: WallpaperId
  className?: string
  style?: CSSProperties
}) {
  return <div className={`wallpaper-thumb ${className}`} data-wp={id} style={style} aria-hidden />
}