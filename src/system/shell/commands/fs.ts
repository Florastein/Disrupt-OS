import {
  basename,
  copyPath,
  dirname,
  ensureDir,
  getNode,
  humanSize,
  isImage,
  isText,
  listNodes,
  matchGlob,
  mimeForName,
  nodeSize,
  removePath,
  renamePath,
  walk,
  writeFile,
} from '../../fs'
import type { FsNode } from '../../types'
import { A, colorDir, colorFile, padVisible, paint } from '../ansi'
import type { Command, CommandContext } from '../types'

const fail = (stderr: string, code = 1) => ({ stderr, code })

function readFileContent(ctx: CommandContext, path: string): { node: FsNode; text: string } | { error: string } {
  const node = getNode(ctx.getFs(), path)
  if (!node) return { error: `No such file or directory` }
  if (node.type === 'dir') return { error: `Is a directory` }
  if (isImage(node)) return { node, text: '' }
  return { node, text: node.content ?? '' }
}

function humanDate(ts: number): string {
  return new Date(ts).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
}

function modeFor(node: FsNode): string {
  if (node.mode) return node.mode
  return node.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'
}

function lsLong(entries: FsNode[], human: boolean): string {
  const total = entries.reduce((sum, node) => sum + nodeSize(node), 0)
  const rows = entries.map((node) => {
    const size = nodeSize(node)
    const sizeText = human ? humanSize(size) : String(size)
    const name = node.type === 'dir' ? colorDir(`${node.name}/`) : colorFile(node.name)
    return `${modeFor(node)} 1 lumen lumen ${sizeText.padStart(7)} ${humanDate(node.modified)} ${name}`
  })
  return `${paint(`total ${total}`, A.gray)}\n${rows.join('\n')}`
}

function lsShort(entries: FsNode[]): string {
  if (entries.length === 0) return ''
  const labels = entries.map((node) => (node.type === 'dir' ? colorDir(`${node.name}/`) : colorFile(node.name)))
  const width = Math.max(...entries.map((node) => node.name.length + (node.type === 'dir' ? 1 : 0))) + 2
  const columns = Math.max(1, Math.min(entries.length, Math.floor(88 / width)))
  const rows: string[] = []
  for (let i = 0; i < labels.length; i += columns) {
    const slice = labels.slice(i, i + columns)
    rows.push(slice.map((label) => padVisible(label, width)).join('').trimEnd())
  }
  return rows.join('\n')
}

const ls: Command = {
  name: 'ls',
  usage: 'ls [-lah] [path…]',
  description: 'List directory contents',
  group: 'Files',
  run: (ctx) => {
    const flags = new Set<string>()
    const paths: string[] = []
    for (const arg of ctx.args) {
      if (arg.startsWith('-') && arg.length > 1) for (const flag of arg.slice(1)) flags.add(flag)
      else paths.push(arg)
    }
    const long = flags.has('l')
    const human = flags.has('h')
    const all = flags.has('a')
    const targets = paths.length ? paths : ['.']
    const blocks: string[] = []
    for (const target of targets) {
      const path = ctx.resolve(target)
      const node = getNode(ctx.getFs(), path)
      if (!node) {
        blocks.push(paint(`ls: cannot access '${target}': No such file or directory`, A.red))
        continue
      }
      if (node.type === 'file') {
        blocks.push(node.name)
        continue
      }
      const entries = listNodes(ctx.getFs(), path, all)
      if (targets.length > 1) blocks.push(paint(`${target}:`, A.bold))
      blocks.push(!entries.length ? '' : long ? lsLong(entries, human) : lsShort(entries))
    }
    return { stdout: blocks.join('\n') + (blocks.length ? '\n' : '') }
  },
}

const cd: Command = {
  name: 'cd',
  usage: 'cd [path]',
  description: 'Change the shell working directory',
  group: 'Files',
  run: (ctx) => {
    const target = ctx.args[0] ?? '~'
    if (target === '-') {
      const previous = ctx.session.env.OLDPWD
      if (!previous) return fail('cd: OLDPWD not set')
      const node = getNode(ctx.getFs(), previous)
      if (!node || node.type !== 'dir') return fail(`cd: ${previous}: No such directory`)
      ctx.session.env.OLDPWD = ctx.session.cwd
      ctx.setCwd(previous)
      return { stdout: `${previous}\n` }
    }
    const path = ctx.resolve(target)
    const node = getNode(ctx.getFs(), path)
    if (!node) return fail(`cd: ${target}: No such file or directory`)
    if (node.type !== 'dir') return fail(`cd: ${target}: Not a directory`)
    ctx.session.env.OLDPWD = ctx.session.cwd
    ctx.setCwd(path)
    return {}
  },
}

const pwd: Command = {
  name: 'pwd',
  usage: 'pwd',
  description: 'Print the working directory',
  group: 'Files',
  run: (ctx) => ({ stdout: `${ctx.session.cwd}\n` }),
}

const cat: Command = {
  name: 'cat',
  usage: 'cat [file…]',
  description: 'Concatenate files to standard output',
  group: 'Files',
  run: (ctx) => {
    if (!ctx.args.length) return { stdout: ctx.stdin }
    let out = ''
    for (const file of ctx.args) {
      const result = readFileContent(ctx, ctx.resolve(file))
      if ('error' in result) return fail(`cat: ${file}: ${result.error}`)
      if (isImage(result.node)) return fail(`cat: ${file}: binary image data (try: open ${file})`)
      out += result.text.endsWith('\n') ? result.text : `${result.text}\n`
    }
    return { stdout: out }
  },
}

const echo: Command = {
  name: 'echo',
  usage: 'echo [-n] [text…]',
  description: 'Print text',
  group: 'Text',
  run: (ctx) => {
    let args = ctx.args
    let newline = true
    if (args[0] === '-n') {
      newline = false
      args = args.slice(1)
    }
    const text = args.join(' ').replace(/\\n/g, '\n').replace(/\\t/g, '\t')
    return { stdout: newline ? `${text}\n` : text }
  },
}

const mkdir: Command = {
  name: 'mkdir',
  usage: 'mkdir [-p] path…',
  description: 'Create directories',
  group: 'Files',
  run: (ctx) => {
    const parents = ctx.args.includes('-p')
    const paths = ctx.args.filter((a) => a !== '-p' && a !== '--parents')
    if (!paths.length) return fail('mkdir: missing operand')
    for (const target of paths) {
      const path = ctx.resolve(target)
      const existing = getNode(ctx.getFs(), path)
      if (existing) {
        if (!parents) return fail(`mkdir: ${target}: File exists`)
        continue
      }
      if (!parents) {
        const parent = getNode(ctx.getFs(), dirname(path))
        if (!parent || parent.type !== 'dir') return fail(`mkdir: ${target}: No such file or directory`)
      }
      try {
        ctx.updateFs((root) => ensureDir(root, path))
      } catch (error) {
        return fail(`mkdir: ${target}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return {}
  },
}

const touch: Command = {
  name: 'touch',
  usage: 'touch file…',
  description: 'Create empty files or update timestamps',
  group: 'Files',
  run: (ctx) => {
    if (!ctx.args.length) return fail('touch: missing file operand')
    for (const target of ctx.args) {
      const path = ctx.resolve(target)
      const node = getNode(ctx.getFs(), path)
      if (node) {
        ctx.updateFs((root) => {
          const clone = structuredClone(root)
          const found = getNode(clone, path)
          if (found) found.modified = Date.now()
          return clone
        })
      } else {
        const parent = getNode(ctx.getFs(), dirname(path))
        if (!parent || parent.type !== 'dir') return fail(`touch: ${target}: No such file or directory`)
        ctx.updateFs((root) => writeFile(root, path, '', mimeForName(path)))
      }
    }
    return {}
  },
}

const rm: Command = {
  name: 'rm',
  usage: 'rm [-rf] path…',
  description: 'Remove files and directories',
  group: 'Files',
  run: async (ctx) => {
    const recursive = ctx.args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === '--recursive')
    const force = ctx.args.some((a) => /^-[a-zA-Z]*f/.test(a) || a === '--force')
    const paths = ctx.args.filter((a) => !a.startsWith('-'))
    if (!paths.length) return fail('rm: missing operand')
    if (paths.some((p) => p === '/' || p === '~' || ctx.resolve(p) === '/home/lumen')) {
      return fail(`rm: refusing to remove protected path`)
    }
    const targets = paths.map((p) => ({ raw: p, path: ctx.resolve(p) }))
    const hasDir = targets.some(({ path }) => getNode(ctx.getFs(), path)?.type === 'dir')
    const existing = targets.filter(({ path }) => getNode(ctx.getFs(), path))
    if (!existing.length) {
      if (force) return {}
      return fail(`rm: cannot remove '${paths[0]}': No such file or directory`)
    }
    if (hasDir && !recursive) return fail('rm: cannot remove directory: use -r')
    if (ctx.host.confirmDestructive) {
      const ok = await ctx.confirm({
        title: recursive ? 'Recursively delete?' : 'Delete these files?',
        body: `Permanently remove ${existing.map((t) => t.raw).join(', ')} from this workspace container. This cannot be undone.`,
        confirmLabel: 'Delete',
        destructive: true,
      })
      if (!ok) return fail('rm: cancelled', 130)
    }
    for (const { path } of existing) {
      ctx.updateFs((root) => removePath(root, path))
    }
    return {}
  },
}

const rmdir: Command = {
  name: 'rmdir',
  usage: 'rmdir dir…',
  description: 'Remove empty directories',
  group: 'Files',
  run: (ctx) => {
    if (!ctx.args.length) return fail('rmdir: missing operand')
    for (const target of ctx.args) {
      const path = ctx.resolve(target)
      const node = getNode(ctx.getFs(), path)
      if (!node) return fail(`rmdir: ${target}: No such directory`)
      if (node.type !== 'dir') return fail(`rmdir: ${target}: Not a directory`)
      if (node.children && Object.keys(node.children).length) return fail(`rmdir: ${target}: Directory not empty`)
      ctx.updateFs((root) => removePath(root, path))
    }
    return {}
  },
}

const cp: Command = {
  name: 'cp',
  usage: 'cp [-r] source… dest',
  description: 'Copy files and directories',
  group: 'Files',
  run: (ctx) => {
    const recursive = ctx.args.some((a) => /^-[a-zA-Z]*[rR]/.test(a))
    const operands = ctx.args.filter((a) => !a.startsWith('-'))
    if (operands.length < 2) return fail('cp: missing destination file operand')
    const dest = operands.pop() as string
    const destPath = ctx.resolve(dest)
    const destNode = getNode(ctx.getFs(), destPath)
    for (const source of operands) {
      const sourcePath = ctx.resolve(source)
      const node = getNode(ctx.getFs(), sourcePath)
      if (!node) return fail(`cp: cannot stat '${source}': No such file or directory`)
      if (node.type === 'dir' && !recursive) return fail(`cp: -r not specified; omitting directory '${source}'`)
      let target = destPath
      if (destNode?.type === 'dir') target = `${destPath}/${node.name}`
      try {
        ctx.updateFs((root) => copyPath(root, sourcePath, target))
      } catch (error) {
        return fail(`cp: ${target}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return {}
  },
}

const mv: Command = {
  name: 'mv',
  usage: 'mv source… dest',
  description: 'Move or rename files and directories',
  group: 'Files',
  run: (ctx) => {
    const operands = ctx.args.filter((a) => !a.startsWith('-'))
    if (operands.length < 2) return fail('mv: missing destination file operand')
    const dest = operands.pop() as string
    const destPath = ctx.resolve(dest)
    const destNode = getNode(ctx.getFs(), destPath)
    for (const source of operands) {
      const sourcePath = ctx.resolve(source)
      if (!getNode(ctx.getFs(), sourcePath)) return fail(`mv: cannot stat '${source}': No such file or directory`)
      let target = destPath
      if (destNode?.type === 'dir') target = `${destPath}/${basename(sourcePath)}`
      try {
        ctx.updateFs((root) => renamePath(root, sourcePath, target))
      } catch (error) {
        return fail(`mv: ${target}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return {}
  },
}

const tree: Command = {
  name: 'tree',
  usage: 'tree [-L depth] [path]',
  description: 'Display a directory tree',
  group: 'Files',
  run: (ctx) => {
    let depth = 4
    let target = '.'
    const args = [...ctx.args]
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-L') depth = Number(args[++i]) || depth
      else if (!args[i].startsWith('-')) target = args[i]
    }
    const start = ctx.resolve(target)
    const rootNode = getNode(ctx.getFs(), start)
    if (!rootNode) return fail(`tree: ${target}: No such directory`)
    let dirs = 0
    let files = 0
    const lines: string[] = [paint(start, A.bold, A.brightBlue)]

    const render = (node: FsNode, prefix: string, level: number) => {
      if (node.type !== 'dir' || !node.children || level > depth) return
      const entries = Object.values(node.children).sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
        return a.name.localeCompare(b.name)
      })
      entries.forEach((child, index) => {
        const last = index === entries.length - 1
        const connector = last ? '└── ' : '├── '
        lines.push(`${paint(prefix + connector, A.gray)}${child.type === 'dir' ? colorDir(child.name) : colorFile(child.name)}`)
        if (child.type === 'dir') {
          dirs++
          render(child, prefix + (last ? '    ' : '│   '), level + 1)
        } else {
          files++
        }
      })
    }

    render(rootNode, '', 1)
    lines.push('')
    lines.push(paint(`${dirs} directories, ${files} files`, A.gray))
    return { stdout: `${lines.join('\n')}\n` }
  },
}

const find: Command = {
  name: 'find',
  usage: 'find [path] [-name pattern]',
  description: 'Search for files in a directory hierarchy',
  group: 'Files',
  run: (ctx) => {
    let target = '.'
    let pattern = ''
    const args = [...ctx.args]
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-name') pattern = args[++i] ?? ''
      else if (!args[i].startsWith('-')) target = args[i]
    }
    const start = ctx.resolve(target)
    if (!getNode(ctx.getFs(), start)) return fail(`find: '${target}': No such file or directory`)
    const results: string[] = []
    walk(ctx.getFs(), start, (node, nodePath) => {
      if (nodePath === start) return
      if (!pattern || matchGlob(pattern, node.name)) results.push(nodePath)
    })
    return { stdout: results.length ? `${results.join('\n')}\n` : '' }
  },
}

const grep: Command = {
  name: 'grep',
  usage: 'grep [-in] pattern [file…]',
  description: 'Search text for a pattern',
  group: 'Text',
  run: (ctx) => {
    const flags = new Set<string>()
    const operands: string[] = []
    for (const arg of ctx.args) {
      if (arg.startsWith('-') && arg.length > 1) for (const f of arg.slice(1)) flags.add(f)
      else operands.push(arg)
    }
    const pattern = operands.shift()
    if (!pattern) return fail('usage: grep [-in] pattern [file…]')
    let regex: RegExp
    try {
      regex = new RegExp(pattern, flags.has('i') ? 'i' : '')
    } catch {
      return fail(`grep: invalid pattern`)
    }
    const files = operands
    const lines: string[] = []
    const scan = (text: string, label?: string) => {
      text.split('\n').forEach((line, index) => {
        const match = regex.test(line)
        if (match !== flags.has('v')) {
          lines.push(`${label ? paint(`${label}:`, A.violet) : ''}${flags.has('n') ? paint(`${index + 1}:`, A.gray) : ''}${line}`)
        }
      })
    }
    if (!files.length) {
      scan(ctx.stdin)
    } else {
      for (const file of files) {
        const result = readFileContent(ctx, ctx.resolve(file))
        if ('error' in result) return fail(`grep: ${file}: ${result.error}`)
        scan(result.text, files.length > 1 ? file : undefined)
      }
    }
    return { stdout: lines.length ? `${lines.join('\n')}\n` : '', code: lines.length ? 0 : 1 }
  },
}

const head: Command = {
  name: 'head',
  usage: 'head [-n count] [file…]',
  description: 'Print the first lines of input',
  group: 'Text',
  run: (ctx) => {
    let count = 10
    const args = [...ctx.args]
    if (args[0] === '-n') count = Number(args[1]) || 10
    const files = args.filter((a) => a !== '-n' && isNaN(Number(a)))
    const source = files.length ? readFileContent(ctx, ctx.resolve(files[0])) : null
    if (source && 'error' in source) return fail(`head: ${files[0]}: ${source.error}`)
    const text = source && 'text' in source ? source.text : ctx.stdin
    const lines = text.split('\n')
    return { stdout: lines.slice(0, count).join('\n') + (text.endsWith('\n') || count < lines.length ? '\n' : '') }
  },
}

const tail: Command = {
  name: 'tail',
  usage: 'tail [-n count] [file…]',
  description: 'Print the last lines of input',
  group: 'Text',
  run: (ctx) => {
    let count = 10
    const args = [...ctx.args]
    if (args[0] === '-n') count = Math.abs(Number(args[1])) || 10
    const files = args.filter((a) => a !== '-n' && isNaN(Number(a)))
    const source = files.length ? readFileContent(ctx, ctx.resolve(files[0])) : null
    if (source && 'error' in source) return fail(`tail: ${files[0]}: ${source.error}`)
    const text = source && 'text' in source ? source.text : ctx.stdin
    const lines = text.replace(/\n$/, '').split('\n')
    return { stdout: lines.slice(-count).join('\n') + '\n' }
  },
}

const wc: Command = {
  name: 'wc',
  usage: 'wc [-lwc] [file…]',
  description: 'Count lines, words, and characters',
  group: 'Text',
  run: (ctx) => {
    const flags = new Set<string>()
    const files = ctx.args.filter((a) => {
      if (a.startsWith('-') && a.length > 1) {
        for (const f of a.slice(1)) flags.add(f)
        return false
      }
      return true
    })
    const showLines = flags.has('l') || (!flags.has('w') && !flags.has('c'))
    const showWords = flags.has('w') || (!flags.has('l') && !flags.has('c'))
    const showChars = flags.has('c') || (!flags.has('l') && !flags.has('w'))
    const count = (text: string) => {
      const lines = text ? text.split('\n').length - (text.endsWith('\n') ? 1 : 0) : 0
      const words = text.trim() ? text.trim().split(/\s+/).length : 0
      return { lines, words, chars: text.length }
    }
    const rows: string[] = []
    if (!files.length) {
      const c = count(ctx.stdin)
      const parts: string[] = []
      if (showLines) parts.push(String(c.lines))
      if (showWords) parts.push(String(c.words))
      if (showChars) parts.push(String(c.chars))
      return { stdout: `${parts.join(' ')}\n` }
    }
    for (const file of files) {
      const result = readFileContent(ctx, ctx.resolve(file))
      if ('error' in result) return fail(`wc: ${file}: ${result.error}`)
      const c = count(result.text)
      const parts: string[] = []
      if (showLines) parts.push(String(c.lines).padStart(4))
      if (showWords) parts.push(String(c.words).padStart(5))
      if (showChars) parts.push(String(c.chars).padStart(6))
      rows.push(`${parts.join(' ')} ${file}`)
    }
    return { stdout: rows.join('\n') + '\n' }
  },
}

const stat: Command = {
  name: 'stat',
  usage: 'stat file…',
  description: 'Show file metadata',
  group: 'Files',
  run: (ctx) => {
    if (!ctx.args.length) return fail('stat: missing operand')
    const lines: string[] = []
    for (const target of ctx.args) {
      const path = ctx.resolve(target)
      const node = getNode(ctx.getFs(), path)
      if (!node) return fail(`stat: cannot statx '${target}': No such file or directory`)
      lines.push(
        `  File: ${node.name}`,
        `  Size: ${nodeSize(node)}\tType: ${node.type === 'dir' ? 'directory' : 'regular file'}`,
        `Access: (${modeFor(node)})  Uid: (1000/lumen)   Gid: (1000/lumen)`,
        `Modify: ${new Date(node.modified).toString()}`,
      )
    }
    return { stdout: lines.join('\n') + '\n' }
  },
}

const chmod: Command = {
  name: 'chmod',
  usage: 'chmod mode file…',
  description: 'Change file permissions',
  group: 'Files',
  run: (ctx) => {
    const [mode, ...files] = ctx.args
    if (!mode || !files.length) return fail('chmod: missing operand')
    if (!/^[0-7]{3,4}$/.test(mode)) return fail(`chmod: invalid mode: '${mode}'`)
    for (const file of files) {
      const path = ctx.resolve(file)
      if (!getNode(ctx.getFs(), path)) return fail(`chmod: cannot access '${file}': No such file or directory`)
      ctx.updateFs((root) => {
        const clone = structuredClone(root)
        const node = getNode(clone, path)
        if (node) {
          const bits = mode.slice(-3)
          const symbolic = (bits[0] === '7' ? 'rwx' : bits[0] === '6' ? 'rw-' : bits[0] === '5' ? 'r-x' : bits[0] === '4' ? 'r--' : '---') +
            (bits[1] === '7' ? 'rwx' : bits[1] === '6' ? 'rw-' : bits[1] === '5' ? 'r-x' : bits[1] === '4' ? 'r--' : '---') +
            (bits[2] === '7' ? 'rwx' : bits[2] === '6' ? 'rw-' : bits[2] === '5' ? 'r-x' : bits[2] === '4' ? 'r--' : '---')
          node.mode = `${node.type === 'dir' ? 'd' : '-'}${symbolic}`
        }
        return clone
      })
    }
    return {}
  },
}

const du: Command = {
  name: 'du',
  usage: 'du [-sh] [path]',
  description: 'Estimate file space usage',
  group: 'Files',
  run: (ctx) => {
    const summary = ctx.args.includes('-s')
    const human = ctx.args.includes('-h')
    const target = ctx.args.find((a) => !a.startsWith('-')) ?? '.'
    const path = ctx.resolve(target)
    const node = getNode(ctx.getFs(), path)
    if (!node) return fail(`du: cannot access '${target}': No such file or directory`)
    const format = (n: number) => (human ? humanSize(n) : String(n))
    if (summary || node.type === 'file') return { stdout: `${format(nodeSize(node))}\t${target}\n` }
    const rows: string[] = []
    walk(ctx.getFs(), path, (child, childPath) => {
      if (child.type === 'dir') rows.push(`${format(nodeSize(child))}\t${childPath}`)
    })
    return { stdout: rows.slice(0, 40).join('\n') + '\n' }
  },
}

const file: Command = {
  name: 'file',
  usage: 'file path…',
  description: 'Determine file type',
  group: 'Files',
  run: (ctx) => {
    if (!ctx.args.length) return fail('file: missing operand')
    const lines = ctx.args.map((target) => {
      const node = getNode(ctx.getFs(), ctx.resolve(target))
      if (!node) return `${target}: cannot open`
      if (node.type === 'dir') return `${target}: directory`
      return `${target}: ${node.mime ?? mimeForName(node.name)}`
    })
    return { stdout: lines.join('\n') + '\n' }
  },
}

const open: Command = {
  name: 'open',
  usage: 'open <app|path>',
  description: 'Open an app or file in the desktop',
  group: 'Desktop',
  run: (ctx) => {
    const target = ctx.args[0]
    if (!target) return fail('open: specify an app or path')
    const apps = ['files', 'terminal', 'notes', 'chat', 'calculator', 'gallery', 'settings', 'welcome', 'about', 'editor']
    if (apps.includes(target)) {
      ctx.openApp(target as never)
      return { stdout: paint(`Opening ${target}…\n`, A.gray) }
    }
    const path = ctx.resolve(target)
    const node = getNode(ctx.getFs(), path)
    if (!node) return fail(`open: ${target}: No such file or directory`)
    if (node.type === 'dir') ctx.openApp('files', { path })
    else if (isImage(node)) ctx.openApp('preview', { path })
    else if (isText(node)) ctx.openApp('editor', { path })
    else return fail(`open: no application for ${target}`)
    return { stdout: paint(`Opening ${path}…\n`, A.gray) }
  },
}

const edit: Command = {
  name: 'edit',
  usage: 'edit path',
  description: 'Open a file in the text editor',
  group: 'Desktop',
  run: (ctx) => {
    const target = ctx.args[0]
    if (!target) return fail('edit: missing file')
    const path = ctx.resolve(target)
    if (!getNode(ctx.getFs(), path)) return fail(`edit: ${target}: No such file or directory`)
    ctx.openApp('editor', { path })
    return {}
  },
}

const basenameCmd: Command = {
  name: 'basename',
  usage: 'basename path [suffix]',
  description: 'Strip directory and suffix from a path',
  group: 'Text',
  run: (ctx) => {
    if (!ctx.args[0]) return fail('basename: missing operand')
    let name = basename(ctx.args[0])
    if (ctx.args[1] && name.endsWith(ctx.args[1])) name = name.slice(0, -ctx.args[1].length)
    return { stdout: `${name}\n` }
  },
}

const dirnameCmd: Command = {
  name: 'dirname',
  usage: 'dirname path',
  description: 'Strip the last component from a path',
  group: 'Text',
  run: (ctx) => {
    if (!ctx.args[0]) return fail('dirname: missing operand')
    return { stdout: `${dirname(ctx.args[0]) || '.'}\n` }
  },
}

export const fsCommands: Command[] = [
  ls,
  cd,
  pwd,
  cat,
  echo,
  mkdir,
  touch,
  rm,
  rmdir,
  cp,
  mv,
  tree,
  find,
  grep,
  head,
  tail,
  wc,
  stat,
  chmod,
  du,
  file,
  open,
  edit,
  basenameCmd,
  dirnameCmd,
]
