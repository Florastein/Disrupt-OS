import { getNode, writeFile } from '../../fs'
import { A, paint } from '../ansi'
import type { Command } from '../types'

const readInput = (ctx: Parameters<Command['run']>[0]): string | { error: string } => {
  if (!ctx.args.length) return ctx.stdin
  let text = ''
  for (const file of ctx.args.filter((a) => !a.startsWith('-'))) {
    const node = getNode(ctx.getFs(), ctx.resolve(file))
    if (!node) return { error: `No such file or directory: ${file}` }
    if (node.type === 'dir') return { error: `Is a directory: ${file}` }
    text += node.content ?? ''
  }
  return text
}

const sort: Command = {
  name: 'sort',
  usage: 'sort [-rn] [file]',
  description: 'Sort lines of text',
  group: 'Text',
  run: (ctx) => {
    const reverse = ctx.args.some((a) => /^-[a-z]*r/.test(a))
    const numeric = ctx.args.some((a) => /^-[a-z]*n/.test(a))
    const input = readInput(ctx)
    if (typeof input !== 'string') return { stderr: `sort: ${input.error}\n`, code: 1 }
    const lines = input.replace(/\n$/, '').split('\n')
    lines.sort((a, b) => (numeric ? Number(a) - Number(b) : a.localeCompare(b)))
    if (reverse) lines.reverse()
    return { stdout: lines.join('\n') + '\n' }
  },
}

const uniq: Command = {
  name: 'uniq',
  usage: 'uniq [-c]',
  description: 'Filter adjacent duplicate lines',
  group: 'Text',
  run: (ctx) => {
    const count = ctx.args.includes('-c')
    const input = readInput(ctx)
    if (typeof input !== 'string') return { stderr: `uniq: ${input.error}\n`, code: 1 }
    const lines = input.replace(/\n$/, '').split('\n')
    const out: string[] = []
    let previous: string | null = null
    let seen = 0
    for (const line of lines) {
      if (line === previous) seen++
      else {
        if (previous !== null) out.push(count ? `${String(seen).padStart(4)} ${previous}` : previous)
        previous = line
        seen = 1
      }
    }
    if (previous !== null) out.push(count ? `${String(seen).padStart(4)} ${previous}` : previous)
    return { stdout: out.join('\n') + '\n' }
  },
}

const rev: Command = {
  name: 'rev',
  usage: 'rev [file]',
  description: 'Reverse each line',
  group: 'Text',
  run: (ctx) => {
    const input = readInput(ctx)
    if (typeof input !== 'string') return { stderr: `rev: ${input.error}\n`, code: 1 }
    return { stdout: input.replace(/\n$/, '').split('\n').map((l) => [...l].reverse().join('')).join('\n') + '\n' }
  },
}

const tr: Command = {
  name: 'tr',
  usage: 'tr set1 set2',
  description: 'Translate or delete characters',
  group: 'Text',
  run: (ctx) => {
    const [from, to] = ctx.args
    if (!from) return { stderr: 'tr: missing operand\n', code: 1 }
    const expand = (set: string) => set.replace(/a-z/g, 'abcdefghijklmnopqrstuvwxyz').replace(/A-Z/g, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').replace(/0-9/g, '0123456789')
    const source = expand(from)
    const target = to ? expand(to) : ''
    let out = ''
    for (const char of ctx.stdin) {
      const index = source.indexOf(char)
      if (index === -1) out += char
      else if (target) out += target[index] ?? target[target.length - 1] ?? char
    }
    return { stdout: out }
  },
}

const cut: Command = {
  name: 'cut',
  usage: 'cut -d delim -f fields',
  description: 'Select fields from lines',
  group: 'Text',
  run: (ctx) => {
    let delimiter = '\t'
    let fields = '1'
    for (let i = 0; i < ctx.args.length; i++) {
      if (ctx.args[i] === '-d') delimiter = ctx.args[++i] ?? delimiter
      if (ctx.args[i] === '-f') fields = ctx.args[++i] ?? '1'
    }
    const indexes = fields.split(',').flatMap((part) => {
      if (part.includes('-')) {
        const [a, b] = part.split('-').map(Number)
        return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i - 1)
      }
      return [Number(part) - 1]
    })
    const input = readInput(ctx)
    if (typeof input !== 'string') return { stderr: `cut: ${input.error}\n`, code: 1 }
    return {
      stdout:
        input
          .replace(/\n$/, '')
          .split('\n')
          .map((line) => line.split(delimiter).filter((_, i) => indexes.includes(i)).join(delimiter))
          .join('\n') + '\n',
    }
  },
}

const seq: Command = {
  name: 'seq',
  usage: 'seq [start] end [step]',
  description: 'Print a sequence of numbers',
  group: 'Text',
  run: (ctx) => {
    const nums = ctx.args.map(Number).filter((n) => !isNaN(n))
    if (!nums.length) return { stderr: 'seq: missing operand\n', code: 1 }
    let start = 1
    let end = nums[0]
    let step = 1
    if (nums.length === 2) [start, end] = nums
    if (nums.length >= 3) [start, end, step] = nums
    if (step === 0) return { stderr: 'seq: step cannot be zero\n', code: 1 }
    const values: string[] = []
    for (let v = start; step > 0 ? v <= end : v >= end; v += step) {
      values.push(String(Number(v.toFixed(6))))
      if (values.length > 5000) break
    }
    return { stdout: values.join('\n') + '\n' }
  },
}

const printf: Command = {
  name: 'printf',
  usage: 'printf format [args…]',
  description: 'Format and print data',
  group: 'Text',
  run: (ctx) => {
    const [format, ...args] = ctx.args
    if (!format) return { stderr: 'printf: usage: printf format [arguments]\n', code: 1 }
    let index = 0
    const out = format.replace(/%[sdc]/g, (token) => {
      const value = args[index++] ?? ''
      if (token === '%d') return String(parseInt(value, 10) || 0)
      if (token === '%c') return value.charAt(0)
      return value
    }).replace(/\\n/g, '\n').replace(/\\t/g, '\t')
    return { stdout: out }
  },
}

const tee: Command = {
  name: 'tee',
  usage: 'tee [-a] file…',
  description: 'Copy standard input to files and stdout',
  group: 'Text',
  run: (ctx) => {
    const append = ctx.args.includes('-a')
    const files = ctx.args.filter((a) => a !== '-a')
    for (const file of files) {
      const path = ctx.resolve(file)
      const existing = getNode(ctx.getFs(), path)
      const content = append && existing?.type === 'file' ? (existing.content ?? '') + ctx.stdin : ctx.stdin
      ctx.updateFs((root) => writeFile(root, path, content))
    }
    return { stdout: ctx.stdin }
  },
}

const helpHint: Command = {
  name: 'usage',
  usage: 'usage',
  description: 'Show command usage hints',
  group: 'Text',
  run: () => ({
    stdout: `${paint('Tip:', A.bold)} pipe commands together, e.g. ${paint("ls /home/lumen | grep md | head -n 3", A.accentSoft)}\n`,
  }),
}

export const textCommands: Command[] = [sort, uniq, rev, tr, cut, seq, printf, tee, helpHint]
