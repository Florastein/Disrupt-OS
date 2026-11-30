import type { CSSProperties } from 'react'
import type { WallpaperId } from '../system/types'

export const wallpaperImage = new URL('../wallpaper.jpg', import.meta.url).href

export function Wallpaper({ id }: { id: WallpaperId }) {
  return (
    <div
      className="wallpaper"
      data-wp={id}
      style={{ '--wallpaper-image': `url("${wallpaperImage}")` } as CSSProperties}
      aria-hidden
    >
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
