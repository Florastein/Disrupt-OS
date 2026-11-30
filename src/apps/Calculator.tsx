import { useEffect, useMemo, useState } from 'react'
import { useOS } from '../system/store'
import { copyText } from './shared'

const OPS = ['÷', '×', '−', '+'] as const

function normalize(expression: string): string {
  return expression.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
}

function evaluate(raw: string): number {
  const source = normalize(raw).replace(/\s+/g, '')
  let index = 0

  const peek = () => source[index]
  const eat = (char: string) => {
    if (source[index] === char) {
      index++
      return true
    }
    return false
  }

  const parseNumber = (): number => {
    const start = index
    while (/[0-9.]/.test(source[index] ?? '')) index++
    if (start === index) throw new Error('Expected a number')
    const value = Number(source.slice(start, index))
    if (!Number.isFinite(value)) throw new Error('Invalid number')
    if (peek() === '%') {
      index++
      return value / 100
    }
    return value
  }

  const parseFactor = (): number => {
    if (eat('+')) return parseFactor()
    if (eat('-')) return -parseFactor()
    if (eat('(')) {
      const value = parseExpression()
      if (!eat(')')) throw new Error('Missing )')
      return value
    }
    return parseNumber()
  }

  const parseTerm = (): number => {
    let value = parseFactor()
    while (peek() === '*' || peek() === '/') {
      const op = source[index++]
      const right = parseFactor()
      if (op === '/') {
        if (right === 0) throw new Error('Cannot divide by zero')
        value /= right
      } else value *= right
    }
    return value
  }

  const parseExpression = (): number => {
    let value = parseTerm()
    while (peek() === '+' || peek() === '-') {
      const op = source[index++]
      const right = parseTerm()
      value = op === '+' ? value + right : value - right
    }
    return value
  }

  if (!source) throw new Error('Empty')
  const value = parseExpression()
  if (index !== source.length) throw new Error('Invalid expression')
  return value
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Error'
  const rounded = Number.parseFloat(value.toPrecision(12))
  if (Math.abs(rounded) >= 1e12 || (Math.abs(rounded) < 1e-9 && rounded !== 0)) return rounded.toExponential(6)
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 })
}

function sanitizeForPreview(expression: string): string {
  return expression.replace(/[+\-*/×÷−.]+$/, '')
}

export function CalculatorApp({ windowId }: { windowId: string }) {
  const active = useOS((s) => s.activeId === windowId)
  const notify = useOS((s) => s.notify)
  const [expression, setExpression] = useState('')
  const [result, setResult] = useState<{ value: number; expression: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const armed = /[+−×÷]$/.test(expression) ? expression.slice(-1) : null

  const preview = useMemo(() => {
    if (error) return error
    if (result) return formatNumber(result.value)
    if (!expression) return '0'
    try {
      const value = evaluate(sanitizeForPreview(expression) || '0')
      return formatNumber(value)
    } catch {
      return '0'
    }
  }, [expression, result, error])

  const reset = () => {
    setExpression('')
    setResult(null)
    setError(null)
  }

  const append = (token: string) => {
    setError(null)
    if (result) {
      if (/^[0-9.]$/.test(token)) {
        setResult(null)
        setExpression(token)
      } else {
        setExpression(`${formatNumber(result.value).replace(/,/g, '')}${token}`)
        setResult(null)
      }
      return
    }
    if (OPS.includes(token as (typeof OPS)[number])) {
      if (!expression) {
        if (token === '−') setExpression('−')
        return
      }
      if (/[+−×÷]$/.test(expression)) {
        setExpression(`${expression.slice(0, -1)}${token}`)
      } else if (/[.−]$/.test(expression) && token === '−') {
        setExpression(`${expression}${token}`)
      } else {
        setExpression(`${expression}${token}`)
      }
      return
    }
    if (token === '.') {
      const lastNumber = expression.split(/[^0-9.]/).pop() ?? ''
      if (lastNumber.includes('.')) return
      setExpression(expression ? `${expression}${lastNumber ? '.' : '0.'}` : '0.')
      return
    }
    setExpression(expression + token)
  }

  const toggleSign = () => {
    setError(null)
    if (result) {
      setResult({ ...result, value: -result.value })
      return
    }
    if (!expression) {
      setExpression('−')
      return
    }
    try {
      const value = evaluate(expression)
      setExpression(formatNumber(-value).replace(/,/g, ''))
    } catch {
      setExpression(expression.startsWith('−') ? expression.slice(1) : `−${expression}`)
    }
  }

  const percent = () => {
    setError(null)
    if (result) {
      setResult({ ...result, value: result.value / 100 })
      return
    }
    if (!expression) return
    if (/[0-9.)%]$/.test(expression)) setExpression(`${expression}%`)
  }

  const equals = () => {
    if (!expression) return
    try {
      const value = evaluate(expression)
      setResult({ value, expression })
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Invalid expression')
    }
  }

  const backspace = () => {
    setError(null)
    if (result) {
      setResult(null)
      return
    }
    setExpression((value) => value.slice(0, -1))
  }

  useEffect(() => {
    if (!active) return
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const key = event.key
      if (/^[0-9]$/.test(key)) {
        event.preventDefault()
        append(key)
      } else if (key === '.' || key === ',') {
        event.preventDefault()
        append('.')
      } else if (key === '+' || key === '-') {
        event.preventDefault()
        append(key === '-' ? '−' : '+')
      } else if (key === '*' || key === 'x' || key === 'X') {
        event.preventDefault()
        append('×')
      } else if (key === '/') {
        event.preventDefault()
        append('÷')
      } else if (key === '%') {
        event.preventDefault()
        percent()
      } else if (key === 'Enter' || key === '=') {
        event.preventDefault()
        equals()
      } else if (key === 'Backspace') {
        event.preventDefault()
        backspace()
      } else if (key === 'Escape' || key === 'c' || key === 'C') {
        event.preventDefault()
        reset()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  })

  const copy = async () => {
    const ok = await copyText(preview.replace(/,/g, ''))
    if (ok) notify('Copied result', preview, 'calculator')
  }

  return (
    <div className="app calc">
      <div className="calc-display" onClick={() => void copy()} title="Click to copy" role="status" aria-live="polite">
        <div className="calc-expr">{result ? result.expression : expression || '\u00a0'}</div>
        <div className="calc-value">{preview}</div>
      </div>
      <div className="calc-pad">
        <button className="calc-btn calc-btn--fn" onClick={reset}>
          AC
        </button>
        <button className="calc-btn calc-btn--fn" onClick={toggleSign}>
          ±
        </button>
        <button className="calc-btn calc-btn--fn" onClick={percent}>
          %
        </button>
        <button className={`calc-btn calc-btn--op ${armed === '÷' ? 'is-armed' : ''}`} onClick={() => append('÷')}>
          ÷
        </button>

        {['7', '8', '9'].map((digit) => (
          <button key={digit} className="calc-btn" onClick={() => append(digit)}>
            {digit}
          </button>
        ))}
        <button className={`calc-btn calc-btn--op ${armed === '×' ? 'is-armed' : ''}`} onClick={() => append('×')}>
          ×
        </button>

        {['4', '5', '6'].map((digit) => (
          <button key={digit} className="calc-btn" onClick={() => append(digit)}>
            {digit}
          </button>
        ))}
        <button className={`calc-btn calc-btn--op ${armed === '−' ? 'is-armed' : ''}`} onClick={() => append('−')}>
          −
        </button>

        {['1', '2', '3'].map((digit) => (
          <button key={digit} className="calc-btn" onClick={() => append(digit)}>
            {digit}
          </button>
        ))}
        <button className={`calc-btn calc-btn--op ${armed === '+' ? 'is-armed' : ''}`} onClick={() => append('+')}>
          +
        </button>

        <button className="calc-btn calc-btn--zero" onClick={() => append('0')}>
          0
        </button>
        <button className="calc-btn" onClick={() => append('.')}>
          .
        </button>
        <button className="calc-btn calc-btn--op" onClick={equals}>
          =
        </button>
      </div>
    </div>
  )
}
