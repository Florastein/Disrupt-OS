import { globPaths } from '../fs'
import type { FsNode } from '../types'

export interface TokenizeOptions {
  env: Record<string, string>
  cwd: string
  fs: FsNode
  home: string
}

interface Token {
  value: string
  quoted: boolean
}

function readVar(text: string, index: number, env: Record<string, string>): { value: string; consumed: number } {
  if (text[index + 1] === '{') {
    const end = text.indexOf('}', index + 2)
    if (end !== -1) {
      const name = text.slice(index + 2, end)
      return { value: env[name] ?? '', consumed: end - index + 1 }
    }
    return { value: '$', consumed: 1 }
  }
  const match = /^[A-Za-z_?][A-Za-z0-9_]*/.exec(text.slice(index + 1))
  if (!match) return { value: '$', consumed: 1 }
  return { value: env[match[0]] ?? '', consumed: match[0].length + 1 }
}

export function tokenize(text: string, opts: TokenizeOptions): string[] {
  const tokens: Token[] = []
  let current = ''
  let quoted = false
  let has = false
  let quote: '"' | "'" | null = null

  const push = () => {
    if (!has) return
    tokens.push({ value: current, quoted })
    current = ''
    quoted = false
    has = false
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]

    if (quote === "'") {
      if (ch === "'") {
        quote = null
        quoted = true
      } else {
        current += ch
        has = true
      }
      continue
    }

    if (quote === '"') {
      if (ch === '"') {
        quote = null
        quoted = true
      } else if (ch === '\\' && i + 1 < text.length && '\\"$`'.includes(text[i + 1])) {
        current += text[++i]
        has = true
      } else if (ch === '$') {
        const expanded = readVar(text, i, opts.env)
        current += expanded.value
        i += expanded.consumed - 1
        has = true
      } else {
        current += ch
        has = true
      }
      continue
    }

    if (ch === "'" || ch === '"') {
      quote = ch
      quoted = true
      has = true
      continue
    }

    if (/\s/.test(ch)) {
      push()
      continue
    }

    if (ch === '\\') {
      if (i + 1 < text.length) {
        current += text[++i]
        has = true
      }
      continue
    }

    if (ch === '$') {
      const expanded = readVar(text, i, opts.env)
      current += expanded.value
      i += expanded.consumed - 1
      has = true
      continue
    }

    current += ch
    has = true
  }

  if (quote) throw new Error('unexpected end of input: unmatched quote')
  const trailingSlashes = text.match(/\\+$/)?.[0].length ?? 0
  if (!quote && trailingSlashes % 2 === 1) throw new Error('unexpected end of input after escape')

  push()

  const result: string[] = []
  for (const token of tokens) {
    let value = token.value
    if (!token.quoted && value.startsWith('~')) {
      value = value === '~' ? opts.home : `${opts.home}${value.slice(1)}`
    }
    if (!token.quoted && /[*?]/.test(value)) {
      const matches = globPaths(opts.fs, opts.cwd, value)
      if (matches.length) {
        result.push(...matches)
        continue
      }
    }
    result.push(value)
  }
  return result
}

export interface SimpleCommand {
  argv: string[]
  redirectIn: string | null
  redirectOut: string | null
  append: boolean
}

export function parseSimple(text: string, opts: TokenizeOptions): SimpleCommand {
  const tokens = tokenize(text, opts)
  const argv: string[] = []
  let redirectIn: string | null = null
  let redirectOut: string | null = null
  let append = false

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token === '>' || token === '>>' || token === '<') {
      const target = tokens[i + 1]
      if (!target || ['>', '>>', '<'].includes(target)) throw new Error(`missing target after ${token}`)
      if (token === '<') redirectIn = target
      else {
        redirectOut = target
        append = token === '>>'
      }
      i++
      continue
    }
    const match = /^(>>|>|<)(.+)$/.exec(token)
    if (match) {
      if (match[1] === '<') redirectIn = match[2]
      else {
        redirectOut = match[2]
        append = match[1] === '>>'
      }
      continue
    }
    argv.push(token)
  }

  return { argv, redirectIn, redirectOut, append }
}

export interface ChainSegment {
  op: ';' | '&&' | '||' | null
  pipeline: string
}

export function splitChain(line: string): ChainSegment[] {
  const segments: ChainSegment[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  let op: ChainSegment['op'] = null

  const flush = () => {
    if (!current.trim()) throw new Error('missing command in command list')
    segments.push({ op, pipeline: current.trim() })
    current = ''
  }

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quote === "'") {
      current += ch
      if (ch === "'") quote = null
      continue
    }
    if (quote === '"') {
      current += ch
      if (ch === '\\' && i + 1 < line.length) {
        current += line[++i]
        continue
      }
      if (ch === '"') quote = null
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      current += ch
      continue
    }
    if (ch === '\\' && i + 1 < line.length) {
      current += ch + line[++i]
      continue
    }
    if (ch === '&' && line[i + 1] === '&') {
      flush()
      op = '&&'
      i++
      continue
    }
    if (ch === '|' && line[i + 1] === '|') {
      flush()
      op = '||'
      i++
      continue
    }
    if (ch === ';') {
      flush()
      op = ';'
      continue
    }
    current += ch
  }
  if (quote) throw new Error('unexpected end of input: unmatched quote')
  if (current.trim()) flush()
  else if (op !== null) throw new Error('unexpected end of input after command operator')
  return segments
}

export function splitPipeline(pipeline: string): string[] {
  const parts: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  for (let i = 0; i < pipeline.length; i++) {
    const ch = pipeline[i]
    if (quote === "'") {
      current += ch
      if (ch === "'") quote = null
      continue
    }
    if (quote === '"') {
      current += ch
      if (ch === '\\' && i + 1 < pipeline.length) {
        current += pipeline[++i]
        continue
      }
      if (ch === '"') quote = null
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      current += ch
      continue
    }
    if (ch === '\\' && i + 1 < pipeline.length) {
      current += ch + pipeline[++i]
      continue
    }
    if (ch === '|') {
      parts.push(current)
      current = ''
      continue
    }
    current += ch
  }
  if (quote) throw new Error('unexpected end of input: unmatched quote')
  parts.push(current)
  const normalized = parts.map((p) => p.trim())
  if (normalized.some((part) => !part)) throw new Error('missing command around pipe')
  return normalized
}
