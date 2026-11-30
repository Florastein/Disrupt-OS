import { useEffect, useRef, useState } from 'react'
import { useOS } from '../system/store'

export function Dialog() {
  const dialog = useOS((s) => s.dialog)
  const resolveDialog = useOS((s) => s.resolveDialog)
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!dialog) return
    setValue(dialog.initialValue ?? '')
    const timer = window.setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }, 40)
    return () => window.clearTimeout(timer)
  }, [dialog])

  useEffect(() => {
    if (!dialog) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        resolveDialog(dialog.kind === 'prompt' ? null : false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dialog, resolveDialog])

  if (!dialog) return null

  const cancel = () => resolveDialog(dialog.kind === 'prompt' ? null : false)

  const choose = (buttonValue: string | boolean | null) => {
    if (dialog.kind === 'prompt' && buttonValue === 'submit') {
      resolveDialog(value)
    } else {
      resolveDialog(buttonValue)
    }
  }

  return (
    <div className="dialog-scrim" onPointerDown={cancel}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={dialog.title}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-title">{dialog.title}</div>
        {dialog.body ? <div className="dialog-body">{dialog.body}</div> : null}

        {dialog.kind === 'prompt' ? (
          <input
            ref={inputRef}
            className="dialog-input"
            value={value}
            placeholder={dialog.placeholder}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                choose('submit')
              } else if (event.key === 'Escape') {
                event.preventDefault()
                cancel()
              }
            }}
          />
        ) : null}

        <div className="dialog-actions">
          {dialog.buttons.map((button) => (
            <button
              key={button.label}
              className={`btn ${button.variant === 'primary' ? 'btn--primary' : button.variant === 'danger' ? 'btn--danger' : ''}`}
              onClick={() => choose(button.value)}
            >
              {button.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
