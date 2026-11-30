import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Copy, Delete, History } from 'lucide-react'
import { useOS } from '../system/store'
import { copyText } from './shared'

const OPS = ['÷', '×', '−', '+'] as const
type Operator = (typeof OPS)[number]
type AngleMode = 'DEG' | 'RAD'
type ScientificFunction = 'sin' | 'cos' | 'tan' | 'asin' | 'acos' | 'atan' | 'ln' | 'log' | 'sqrt' | 'inv'

const HISTORY_KEY = 'lumen-calc-history-v1'
const HISTORY_LIMIT = 20

type HistoryEntry = { expression: string; value: number; at: number }
type Result = { value: number; expression: string }

type CalcState = {
  expression: string
  result: Result | null
  error: string | null
  history: HistoryEntry[]
}

type CalcAction =
  | { type: 'token'; token: string }
  | { type: 'sign' }
  | { type: 'percent' }
  | { type: 'function'; name: ScientificFunction }
  | { type: 'equals'; angleMode: AngleMode }
  | { type: 'backspace' }
  | { type: 'clear' }
  | { type: 'recall'; value: number }
  | { type: 'clearHistory' }

function normalize(expression: string): string {
  return expression.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')
}

function evaluate(raw: string, angleMode: AngleMode = 'DEG'): number {
  const source = normalize(raw).replace(/π/g, 'pi').replace(/\s+/g, '')
  let index = 0

  const peek = () => source[index]
  const eat = (char: string) => {
    if (source[index] === char) {
      index++
      return true
    }
    return false
  }

  const applyFunction = (name: ScientificFunction, value: number): number => {
    const radians = angleMode === 'DEG' ? (value * Math.PI) / 180 : value
    const cleanTrigResult = (result: number) => Math.abs(result) < 1e-14 ? 0 : result
    switch (name) {
      case 'sin': return cleanTrigResult(Math.sin(radians))
      case 'cos': return cleanTrigResult(Math.cos(radians))
      case 'tan':
        if (Math.abs(Math.cos(radians)) < 1e-12) throw new Error('Undefined tangent')
        return cleanTrigResult(Math.tan(radians))
      case 'asin': {
        const result = Math.asin(value)
        return angleMode === 'DEG' ? (result * 180) / Math.PI : result
      }
      case 'acos': {
        const result = Math.acos(value)
        return angleMode === 'DEG' ? (result * 180) / Math.PI : result
      }
      case 'atan': {
        const result = Math.atan(value)
        return angleMode === 'DEG' ? (result * 180) / Math.PI : result
      }
      case 'ln':
        if (value <= 0) throw new Error('ln requires a number greater than zero')
        return Math.log(value)
      case 'log':
        if (value <= 0) throw new Error('log requires a number greater than zero')
        return Math.log10(value)
      case 'sqrt':
        if (value < 0) throw new Error('Square root requires a non-negative number')
        return Math.sqrt(value)
      case 'inv':
        if (value === 0) throw new Error('Cannot divide by zero')
        return 1 / value
      default:
        throw new Error('Unknown function')
    }
  }

  let parseExpression: () => number = () => {
    throw new Error('Invalid expression')
  }

  const parsePrimary = (): number => {
    let value: number
    if (eat('(')) {
      value = parseExpression()
      if (!eat(')')) throw new Error('Missing )')
    } else if (/[a-z]/i.test(peek() ?? '')) {
      const identifier = source.slice(index).match(/^[a-z]+/i)?.[0].toLowerCase()
      if (!identifier) throw new Error('Expected a value')
      index += identifier.length
      if (identifier === 'pi') value = Math.PI
      else if (identifier === 'e') value = Math.E
      else if (['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'ln', 'log', 'sqrt', 'inv'].includes(identifier)) {
        if (!eat('(')) throw new Error(`Expected ( after ${identifier}`)
        const argument = parseExpression()
        if (!eat(')')) throw new Error('Missing )')
        value = applyFunction(identifier as ScientificFunction, argument)
      } else {
        throw new Error(`Unknown function: ${identifier}`)
      }
    } else {
      const number = source.slice(index).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i)?.[0]
      if (!number) throw new Error('Expected a number')
      index += number.length
      value = Number(number)
    }

    while (peek() === '%' || peek() === '!') {
      if (eat('%')) {
        value /= 100
      } else if (eat('!')) {
        if (value < 0 || !Number.isInteger(value) || value > 170) {
          throw new Error('Factorial supports integers from 0 to 170')
        }
        let factorial = 1
        for (let i = 2; i <= value; i++) factorial *= i
        value = factorial
      }
    }
    if (!Number.isFinite(value)) throw new Error('Invalid result')
    return value
  }

  const parsePower = (): number => {
    const base = parsePrimary()
    return eat('^') ? base ** parseUnary() : base
  }

  const parseUnary = (): number => {
    if (eat('+')) return parseUnary()
    if (eat('-')) return -parseUnary()
    return parsePower()
  }

  const parseTerm = (): number => {
    let value = parseUnary()
    while (peek() === '*' || peek() === '/') {
      const op = source[index++]
      const right = parseUnary()
      if (op === '/') {
        if (right === 0) throw new Error('Cannot divide by zero')
        value /= right
      } else value *= right
    }
    return value
  }

  parseExpression = () => {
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
  if (!Number.isFinite(value)) throw new Error('Invalid result')
  return value
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Error'
  const rounded = Number.parseFloat(value.toPrecision(12))
  if (Math.abs(rounded) >= 1e12 || (Math.abs(rounded) < 1e-9 && rounded !== 0)) return rounded.toExponential(6)
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 })
}

function rawNumber(value: number): string {
  return formatNumber(value).replace(/,/g, '')
}

function expressionNumber(value: number): string {
  return rawNumber(value).replace(/^-/, '−')
}

function sanitizeForPreview(expression: string): string {
  const completeTokens = expression.replace(/[+\-*/×÷−^.]+$/, '')
  const openCount = (completeTokens.match(/\(/g) ?? []).length
  const closeCount = (completeTokens.match(/\)/g) ?? []).length
  return `${completeTokens}${')'.repeat(Math.max(0, openCount - closeCount))}`
}

function isOperator(token: string): token is Operator {
  return (OPS as readonly string[]).includes(token)
}

function isBinaryOperator(token: string | undefined): boolean {
  return token === '^' || (token != null && isOperator(token))
}

function toggleExpressionSign(expression: string): string {
  if (!expression) return '−'

  const last = expression[expression.length - 1]
  if (last && isBinaryOperator(last)) {
    const previous = expression[expression.length - 2]
    const isUnaryMinus = last === '−' && (!previous || isBinaryOperator(previous) || previous === '(')
    return isUnaryMinus ? expression.slice(0, -1) : `${expression}−`
  }

  const match = expression.match(/(−?)(\d+(?:\.\d*)?|\.\d+)(%?)$/)
  if (!match || match.index === undefined) return expression

  const [, sign, number, percent] = match
  const previous = expression[match.index - 1]
  const hasUnaryMinus = sign === '−' && (match.index === 0 || (previous != null && (isBinaryOperator(previous) || previous === '(')))
  const numberStart = match.index + (sign === '−' && !hasUnaryMinus ? 1 : 0)
  const prefix = expression.slice(0, numberStart)
  return `${prefix}${hasUnaryMinus ? '' : '−'}${number}${percent}`
}

function isHistoryEntry(entry: unknown): entry is HistoryEntry {
  if (!entry || typeof entry !== 'object') return false
  const candidate = entry as Partial<HistoryEntry>
  return (
    typeof candidate.expression === 'string' &&
    typeof candidate.value === 'number' &&
    Number.isFinite(candidate.value)
  )
}

function loadHistory(): HistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isHistoryEntry).slice(0, HISTORY_LIMIT)
  } catch {
    return []
  }
}

function emptyState(history: HistoryEntry[] = []): CalcState {
  return { expression: '', result: null, error: null, history }
}

function withToken(state: CalcState, token: string): CalcState {
  const { expression, result } = state
  const currentExpression = result ? '' : expression

  if (token === 'π' || token === 'e') {
    const needsMultiply = /[0-9πe)%!]$/.test(currentExpression)
    return { ...state, expression: `${currentExpression}${needsMultiply ? '×' : ''}${token}`, result: null, error: null }
  }

  if (token === '(') {
    const needsMultiply = /[0-9πe)%!]$/.test(currentExpression)
    return { ...state, expression: `${currentExpression}${needsMultiply ? '×' : ''}(`, result: null, error: null }
  }

  if (result) {
    if (token === '.') return { ...state, expression: '0.', result: null, error: null }
    if (/^[0-9]$/.test(token)) return { ...state, expression: token, result: null, error: null }
    return { ...state, expression: expressionNumber(result.value) + token, result: null, error: null }
  }

  if (isOperator(token) || token === '^') {
    if (!expression) {
      return token === '−' ? { ...state, expression: '−', error: null } : { ...state, error: null }
    }
    const last = expression[expression.length - 1]
    if (isBinaryOperator(last)) {
      const previous = expression[expression.length - 2]
      const isUnaryMinus = last === '−' && (!previous || isBinaryOperator(previous) || previous === '(')
      if (token === '−') {
        if (isUnaryMinus) return state
        return { ...state, expression: expression + token, error: null }
      }
      const prefix = isUnaryMinus ? expression.slice(0, -2) : expression.slice(0, -1)
      return { ...state, expression: prefix + token, error: null }
    }
    return { ...state, expression: expression + token, error: null }
  }

  if (token === '.') {
    const lastNumber = expression.split(/[^0-9.]/).pop() ?? ''
    if (lastNumber.includes('.')) return { ...state, error: null }
    const needsMultiply = /[πe)%!]$/.test(expression)
    return {
      ...state,
      expression: expression ? `${expression}${needsMultiply ? '×' : ''}${lastNumber ? '.' : '0.'}` : '0.',
      error: null,
    }
  }

  if (/^[0-9]$/.test(token)) {
    if (/[πe)%!]$/.test(expression)) {
      return { ...state, expression: `${expression}×${token}`, error: null }
    }
    const lastNumber = expression.split(/[^0-9.]/).pop() ?? ''
    if (lastNumber === '0') {
      return { ...state, expression: expression.slice(0, -1) + token, error: null }
    }
  }

  return { ...state, expression: expression + token, error: null }
}

function withFunction(state: CalcState, name: ScientificFunction): CalcState {
  const expression = state.result ? expressionNumber(state.result.value) : state.expression
  const completeOperand = /[0-9πe)%!]$/.test(expression) && !/[+−×÷^(]$/.test(expression)
  return {
    ...state,
    expression: completeOperand ? `${name}(${expression})` : `${expression}${name}(`,
    result: null,
    error: null,
  }
}

function calcReducer(state: CalcState, action: CalcAction): CalcState {
  switch (action.type) {
    case 'token':
      return withToken(state, action.token)
    case 'function':
      return withFunction(state, action.name)
    case 'sign': {
      if (state.result) {
        const value = -state.result.value
        return { ...state, result: { ...state.result, value, expression: expressionNumber(value) }, error: null }
      }
      return { ...state, expression: toggleExpressionSign(state.expression), error: null }
    }
    case 'percent': {
      if (state.result) {
        const value = state.result.value / 100
        return { ...state, result: { ...state.result, value, expression: `${expressionNumber(state.result.value)}%` }, error: null }
      }
      if (!state.expression) return state
      if (/[0-9.)]$/.test(state.expression)) {
        return { ...state, expression: `${state.expression}%`, error: null }
      }
      return state
    }
    case 'equals': {
      if (!state.expression) return state
      try {
        const value = evaluate(state.expression, action.angleMode)
        const top = state.history[0]
        const duplicate = top && top.expression === state.expression && top.value === value
        const history = duplicate
          ? state.history
          : [{ expression: state.expression, value, at: Date.now() }, ...state.history].slice(0, HISTORY_LIMIT)
        return { ...state, result: { value, expression: state.expression }, error: null, history }
      } catch (caught) {
        return {
          ...state,
          error: caught instanceof Error ? caught.message : 'Invalid expression',
        }
      }
    }
    case 'backspace': {
      if (state.result) return { ...state, result: null, error: null }
      return { ...state, expression: state.expression.slice(0, -1), error: null }
    }
    case 'recall':
      return { ...state, expression: expressionNumber(action.value), result: null, error: null }
    case 'clear':
      return emptyState(state.history)
    case 'clearHistory':
      return { ...state, history: [] }
    default:
      return state
  }
}

export function CalculatorApp({ windowId }: { windowId: string }) {
  const active = useOS((s) => s.activeId === windowId)
  const notify = useOS((s) => s.notify)
  const [state, dispatch] = useReducer(calcReducer, undefined, () => emptyState(loadHistory()))
  const [showHistory, setShowHistory] = useState(false)
  const [scientific, setScientific] = useState(false)
  const [secondTrig, setSecondTrig] = useState(false)
  const [angleMode, setAngleMode] = useState<AngleMode>('DEG')
  const exprRef = useRef<HTMLDivElement>(null)

  const { expression, result, error, history } = state
  const armed = /[+−×÷^]$/.test(expression) ? expression.slice(-1) : null

  const preview = useMemo(() => {
    if (error) return error
    if (result) return formatNumber(result.value)
    if (!expression) return '0'
    try {
      const value = evaluate(sanitizeForPreview(expression) || '0', angleMode)
      return formatNumber(value)
    } catch {
      return '0'
    }
  }, [expression, result, error, angleMode])

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
    } catch {}
  }, [history])

  useEffect(() => {
    const node = exprRef.current
    if (node) node.scrollLeft = node.scrollWidth
  }, [expression, result])

  useEffect(() => {
    if (!active) return
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.isContentEditable || (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
        return
      }
      if (event.key === 'Enter' && target instanceof HTMLElement && target.closest('button')) return
      const actions: Record<string, () => void> = {
        '.': () => dispatch({ type: 'token', token: '.' }),
        ',': () => dispatch({ type: 'token', token: '.' }),
        '+': () => dispatch({ type: 'token', token: '+' }),
        '-': () => dispatch({ type: 'token', token: '−' }),
        '*': () => dispatch({ type: 'token', token: '×' }),
        x: () => dispatch({ type: 'token', token: '×' }),
        X: () => dispatch({ type: 'token', token: '×' }),
        '/': () => dispatch({ type: 'token', token: '÷' }),
        '%': () => dispatch({ type: 'percent' }),
        Enter: () => dispatch({ type: 'equals', angleMode }),
        '=': () => dispatch({ type: 'equals', angleMode }),
        '^': () => dispatch({ type: 'token', token: '^' }),
        '(': () => dispatch({ type: 'token', token: '(' }),
        ')': () => dispatch({ type: 'token', token: ')' }),
        '!': () => dispatch({ type: 'token', token: '!' }),
        Backspace: () => dispatch({ type: 'backspace' }),
        Delete: () => dispatch({ type: 'backspace' }),
        Escape: () => {
          if (showHistory) setShowHistory(false)
          else dispatch({ type: 'clear' })
        },
        c: () => dispatch({ type: 'clear' }),
        C: () => dispatch({ type: 'clear' }),
      }
      if (scientific && (event.key === 'e' || event.key === 'E')) {
        event.preventDefault()
        dispatch({ type: 'token', token: 'e' })
        return
      }
      if (scientific && (event.key === 'p' || event.key === 'P')) {
        event.preventDefault()
        dispatch({ type: 'token', token: 'π' })
        return
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        dispatch({ type: 'token', token: event.key })
        return
      }
      const action = actions[event.key]
      if (action) {
        event.preventDefault()
        action()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [active, showHistory, angleMode, scientific])

  const copy = async () => {
    if (error) return
    const ok = await copyText(preview.replace(/,/g, ''))
    if (ok) notify('Copied result', preview, 'calculator')
  }

  return (
    <div className={`app calc ${scientific ? 'is-scientific' : ''}`}>
      <div className="calc-display">
        <div className="calc-tools">
          <button
            type="button"
            className="calc-tool"
            onClick={() => setShowHistory((open) => !open)}
            aria-label="Calculation history"
            aria-expanded={showHistory}
            aria-controls="calc-history"
          >
            <History size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="calc-tool"
            onClick={() => dispatch({ type: 'backspace' })}
            aria-label="Backspace"
          >
            <Delete size={15} aria-hidden="true" />
          </button>
          <button type="button" className="calc-tool" onClick={() => void copy()} aria-label="Copy result">
            <Copy size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="calc-mode-toggle"
            onClick={() => setScientific((enabled) => !enabled)}
            aria-label="Scientific mode"
            aria-pressed={scientific}
            title="Toggle scientific mode"
          >
            SCI
          </button>
        </div>
        <div className="calc-expr" ref={exprRef}>
          {result ? result.expression : expression || '\u00a0'}
        </div>
        <div
          className="calc-value"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-long={preview.length > 11 || undefined}
        >
          {preview}
        </div>
      </div>

      {showHistory ? (
        <div className="calc-history" id="calc-history" role="group" aria-label="Calculation history">
          <div className="calc-history-head">
            <span>Recent</span>
            {history.length > 0 && (
              <button
                type="button"
                className="calc-history-clear"
                onClick={() => dispatch({ type: 'clearHistory' })}
              >
                Clear
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="calc-history-empty">
              Results you calculate appear here. Press <kbd>=</kbd> to save one.
            </p>
          ) : (
            <ol className="calc-history-list" role="list">
              {history.map((entry) => (
                <li key={`${entry.at}-${entry.expression}`}>
                  <button
                    type="button"
                    className="calc-history-item"
                    onClick={() => {
                      dispatch({ type: 'recall', value: entry.value })
                      setShowHistory(false)
                    }}
                    aria-label={`Use result ${formatNumber(entry.value)} from ${entry.expression}`}
                  >
                    <span className="calc-history-expr">{entry.expression} =</span>
                    <span className="calc-history-value">{formatNumber(entry.value)}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : (
        <>
        {scientific && (
          <div className="calc-science-pad" role="group" aria-label="Scientific functions">
            <button type="button" className="calc-btn calc-btn--fn calc-sci-btn" onClick={() => setSecondTrig((enabled) => !enabled)} aria-pressed={secondTrig} aria-label="Toggle inverse trigonometric functions">2nd</button>
            <button type="button" className="calc-btn calc-btn--fn calc-sci-btn" onClick={() => setAngleMode((mode) => mode === 'DEG' ? 'RAD' : 'DEG')} aria-label={`Angle mode: ${angleMode}`} title="Change angle mode">{angleMode}</button>
            {(['sin', 'cos', 'tan'] as const).map((name) => {
              const inverse: Record<typeof name, ScientificFunction> = { sin: 'asin', cos: 'acos', tan: 'atan' }
              const functionName = secondTrig ? inverse[name] : name
              return (
                <button key={name} type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'function', name: functionName })} aria-label={`${functionName} function`}>
                  {functionName}
                </button>
              )
            })}
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'function', name: 'ln' })} aria-label="Natural logarithm">ln</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'function', name: 'log' })} aria-label="Base 10 logarithm">log</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'function', name: 'sqrt' })} aria-label="Square root">√</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: '^2' })} aria-label="Square">x²</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: '^' })} aria-label="Power" aria-pressed={armed === '^'}>xʸ</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: 'π' })} aria-label="Pi">π</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: 'e' })} aria-label="Euler's number">e</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: '(' })} aria-label="Open parenthesis">(</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: ')' })} aria-label="Close parenthesis">)</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'function', name: 'inv' })} aria-label="Reciprocal">1/x</button>
            <button type="button" className="calc-btn calc-sci-btn" onClick={() => dispatch({ type: 'token', token: '!' })} aria-label="Factorial">n!</button>
          </div>
        )}
        <div className="calc-pad" role="group" aria-label="Keypad">
          <button
            type="button"
            className="calc-btn calc-btn--fn"
            onClick={() => dispatch({ type: 'clear' })}
            aria-label="Clear"
          >
            AC
          </button>
          <button
            type="button"
            className="calc-btn calc-btn--fn"
            onClick={() => dispatch({ type: 'sign' })}
            aria-label="Toggle sign"
          >
            ±
          </button>
          <button
            type="button"
            className="calc-btn calc-btn--fn"
            onClick={() => dispatch({ type: 'percent' })}
            aria-label="Percent"
          >
            %
          </button>
          <button
            type="button"
            className="calc-btn calc-btn--op"
            aria-pressed={armed === '÷'}
            onClick={() => dispatch({ type: 'token', token: '÷' })}
            aria-label="Divide"
          >
            ÷
          </button>

          {['7', '8', '9'].map((digit) => (
            <button key={digit} type="button" className="calc-btn" onClick={() => dispatch({ type: 'token', token: digit })}>
              {digit}
            </button>
          ))}
          <button
            type="button"
            className="calc-btn calc-btn--op"
            aria-pressed={armed === '×'}
            onClick={() => dispatch({ type: 'token', token: '×' })}
            aria-label="Multiply"
          >
            ×
          </button>

          {['4', '5', '6'].map((digit) => (
            <button key={digit} type="button" className="calc-btn" onClick={() => dispatch({ type: 'token', token: digit })}>
              {digit}
            </button>
          ))}
          <button
            type="button"
            className="calc-btn calc-btn--op"
            aria-pressed={armed === '−'}
            onClick={() => dispatch({ type: 'token', token: '−' })}
            aria-label="Subtract"
          >
            −
          </button>

          {['1', '2', '3'].map((digit) => (
            <button key={digit} type="button" className="calc-btn" onClick={() => dispatch({ type: 'token', token: digit })}>
              {digit}
            </button>
          ))}
          <button
            type="button"
            className="calc-btn calc-btn--op"
            aria-pressed={armed === '+'}
            onClick={() => dispatch({ type: 'token', token: '+' })}
            aria-label="Add"
          >
            +
          </button>

          <button type="button" className="calc-btn calc-btn--zero" onClick={() => dispatch({ type: 'token', token: '0' })}>
            0
          </button>
          <button
            type="button"
            className="calc-btn"
            onClick={() => dispatch({ type: 'token', token: '.' })}
            aria-label="Decimal point"
          >
            .
          </button>
          <button type="button" className="calc-btn calc-btn--op" onClick={() => dispatch({ type: 'equals', angleMode })} aria-label="Equals">
            =
          </button>
        </div>
        </>
      )}
    </div>
  )
}
