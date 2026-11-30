import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Orbit } from 'lucide-react'
import { useOS } from '../system/store'

const BOOT_LINES = [
  'initializing lumen kernel 1.0.0-liquid',
  'mounting isolated workspace containers',
  'starting liquid glass compositor',
  'establishing collaboration transport',
  'restoring desktop session',
  'ready',
]

export function BootScreen() {
  const bootDone = useOS((s) => s.bootDone)
  const [progress, setProgress] = useState(0)
  const doneRef = useRef(false)

  useEffect(() => {
    const fast = sessionStorage.getItem('lumen-session') === '1'
    const total = fast ? 900 : 2200
    const start = performance.now()
    let raf = 0
    const tick = () => {
      const elapsed = performance.now() - start
      const ratio = Math.min(1, elapsed / total)
      const eased = 1 - Math.pow(1 - ratio, 2.4)
      setProgress(Math.round(eased * 100))
      if (ratio < 1) {
        raf = requestAnimationFrame(tick)
      } else if (!doneRef.current) {
        doneRef.current = true
        window.setTimeout(() => bootDone(), 260)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [bootDone])

  const visibleLines = BOOT_LINES.slice(0, Math.max(1, Math.ceil((progress / 100) * BOOT_LINES.length)))

  return (
    <motion.div
      className="boot"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, filter: 'blur(10px)' }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="boot-logo">
        <Orbit size={64} strokeWidth={1.1} />
      </div>
      <div className="boot-name">LUMEN</div>
      <div className="boot-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="boot-log" aria-live="polite">
        {visibleLines.map((line, index) => (
          <div key={line} style={{ opacity: index === visibleLines.length - 1 ? 1 : 0.6 }}>
            {index === BOOT_LINES.length - 1 ? `${line}.` : `[ok] ${line}`}
          </div>
        ))}
      </div>
    </motion.div>
  )
}
