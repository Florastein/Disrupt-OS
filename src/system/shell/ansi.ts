export const A = {
  reset: '\u001b[0m',
  bold: '\u001b[1m',
  dim: '\u001b[2m',
  italic: '\u001b[3m',
  underline: '\u001b[4m',
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  magenta: '\u001b[35m',
  cyan: '\u001b[36m',
  white: '\u001b[37m',
  gray: '\u001b[90m',
  brightRed: '\u001b[91m',
  brightGreen: '\u001b[92m',
  brightYellow: '\u001b[93m',
  brightBlue: '\u001b[94m',
  brightMagenta: '\u001b[95m',
  brightCyan: '\u001b[96m',
  accent: '\u001b[38;5;39m',
  accentSoft: '\u001b[38;5;75m',
  violet: '\u001b[38;5;135m',
  pink: '\u001b[38;5;205m',
  orange: '\u001b[38;5;214m',
  lime: '\u001b[38;5;114m',
} as const

export function paint(text: string, ...codes: string[]): string {
  return `${codes.join('')}${text}${A.reset}`
}

export function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*m/g, '')
}

export function padVisible(text: string, width: number): string {
  const visible = stripAnsi(text).length
  return visible >= width ? text : text + ' '.repeat(width - visible)
}

export function colorDir(name: string): string {
  return paint(name, A.bold, A.brightBlue)
}

export function colorFile(name: string): string {
  const lower = name.toLowerCase()
  if (lower.endsWith('.md')) return paint(name, A.brightYellow)
  if (lower.endsWith('.svg') || lower.endsWith('.png') || lower.endsWith('.jpg')) return paint(name, A.brightMagenta)
  if (lower.endsWith('.sh') || lower.endsWith('.js') || lower.endsWith('.ts')) return paint(name, A.brightGreen)
  if (name.startsWith('.')) return paint(name, A.gray)
  return name
}
