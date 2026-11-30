import { AnimatePresence, motion } from 'framer-motion'
import { useOS, snapRect } from '../system/store'
import { Wallpaper } from './Wallpaper'
import { DesktopIcons, Widgets } from './DesktopIcons'
import { MenuBar } from './MenuBar'
import { Dock } from './Dock'
import { WindowFrame } from './WindowFrame'

export function Desktop() {
  const settings = useOS((s) => s.settings)
  const workspace = useOS((s) => s.workspace)
  const windows = useOS((s) => s.windows)
  const snapPreview = useOS((s) => s.snapPreview)

  const visible = windows.filter((win) => win.workspace === workspace).sort((a, b) => a.z - b.z)
  const preview = snapPreview ? snapRect(snapPreview) : null

  return (
    <div className="desktop-stage">
      <Wallpaper id={settings.wallpaper} />

      <div className="desktop-layer">
        <DesktopIcons />
        <Widgets workspace={workspace} />
      </div>

      <div className="window-layer">
        <AnimatePresence initial={false}>
          {visible.map((win) => (
            <WindowFrame key={win.id} win={win} />
          ))}
        </AnimatePresence>
      </div>

      {preview ? (
        <motion.div
          className="snap-preview"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          style={{ left: preview.x, top: preview.y, width: preview.w, height: preview.h }}
        />
      ) : null}

      <MenuBar />
      <Dock />
    </div>
  )
}
