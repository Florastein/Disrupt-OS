import { HOME, dirname, getNode, mimeForName, resolvePath, writeFile } from '../fs'
import { getCommand } from './registry'
import { parseSimple, splitChain, splitPipeline, tokenize } from './tokenize'
import type { CommandResult, ExecResult, ShellHost, ShellSession } from './types'

function append(buffer: string, chunk: string): string {
  if (!chunk) return buffer
  if (!buffer) return chunk
  return buffer.endsWith('\n') || chunk.startsWith('\n') ? buffer + chunk : `${buffer}\n${chunk}`
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function runPipeline(pipeline: string, session: ShellSession, host: ShellHost): Promise<ExecResult> {
  let parts: string[]
  try {
    parts = splitPipeline(pipeline)
  } catch (error) {
    return { stdout: '', stderr: `bash: ${errorMessage(error)}\n`, code: 2, clear: false, exit: false, cwd: session.cwd }
  }
  let stdin = ''
  let stdout = ''
  let stderr = ''
  let code = 0
  let clear = false
  let exit = false

  for (const part of parts) {
    const fs = host.getFs()
    let parsed
    try {
      parsed = parseSimple(part, { env: session.env, cwd: session.cwd, fs, home: HOME })
    } catch (error) {
      return { stdout, stderr: append(stderr, `bash: ${errorMessage(error)}\n`), code: 2, clear, exit, cwd: session.cwd }
    }
    if (parsed.argv.length === 0) continue

    let argv = parsed.argv
    const alias = session.aliases[argv[0]]
    if (alias) {
      try {
        const aliasTokens = tokenize(alias, { env: session.env, cwd: session.cwd, fs, home: HOME })
        argv = [...aliasTokens, ...argv.slice(1)]
      } catch (error) {
        return { stdout, stderr: append(stderr, `bash: alias: ${errorMessage(error)}\n`), code: 2, clear, exit, cwd: session.cwd }
      }
    }

    if (parsed.redirectIn) {
      const path = resolvePath(session.cwd, parsed.redirectIn)
      const node = getNode(fs, path)
      if (!node || node.type === 'dir') {
        stderr = append(stderr, `bash: ${parsed.redirectIn}: No such file or directory`)
        code = 1
        continue
      }
      stdin = node.content ?? ''
    }

    const name = argv[0]
    const command = getCommand(name)
    if (!command) {
      stderr = append(stderr, `bash: ${name}: command not found`)
      code = 127
      session.env['?'] = '127'
      continue
    }

    const ctx = {
      argv,
      args: argv.slice(1),
      raw: part,
      stdin,
      session,
      host,
      getFs: () => host.getFs(),
      updateFs: (mutate: (root: ReturnType<ShellHost['getFs']>) => ReturnType<ShellHost['getFs']>) => host.updateFs(mutate),
      resolve: (path: string) => resolvePath(session.cwd, path, HOME),
      setCwd: (path: string) => {
        session.cwd = path
        host.setCwd(path)
      },
      notify: host.notify,
      confirm: host.confirm,
      prompt: host.prompt,
      openApp: host.openApp,
      run: (line: string) => runShell(line, session, host),
    }

    let result: CommandResult
    try {
      result = await command.run(ctx)
    } catch (error) {
      result = { stderr: `${name}: ${errorMessage(error)}`, code: 1 }
    }

    let output = result.stdout ?? ''
    code = result.code ?? 0

    if (parsed.redirectOut) {
      const target = resolvePath(session.cwd, parsed.redirectOut)
      try {
        const root = host.getFs()
        const parent = getNode(root, dirname(target))
        if (!parent || parent.type !== 'dir') throw new Error('No such file or directory')
        const existing = getNode(root, target)
        const content = parsed.append && existing?.type === 'file' ? (existing.content ?? '') + output : output
        host.updateFs((current) => writeFile(current, target, content, mimeForName(target)))
      } catch (error) {
        stderr = append(stderr, `bash: ${parsed.redirectOut}: ${errorMessage(error)}`)
        code = 1
        output = ''
      }
    }

    if (result.stderr) stderr = append(stderr, result.stderr)
    stdout = output
    stdin = output
    if (result.clear) clear = true
    if (result.exit) exit = true
    session.env['?'] = String(code)
    if (clear || exit) break
  }

  return { stdout, stderr, code, clear, exit, cwd: session.cwd }
}

export async function runShell(line: string, session: ShellSession, host: ShellHost): Promise<ExecResult> {
  const trimmed = line.trim()
  if (!trimmed) {
    return { stdout: '', stderr: '', code: 0, clear: false, exit: false, cwd: session.cwd }
  }
  let segments
  try {
    segments = splitChain(trimmed)
  } catch (error) {
    return { stdout: '', stderr: `bash: ${errorMessage(error)}\n`, code: 2, clear: false, exit: false, cwd: session.cwd }
  }
  const stdoutChunks: string[] = []
  const stderrChunks: string[] = []
  let code = 0
  let clear = false
  let exit = false

  for (const segment of segments) {
    const previousOk = code === 0
    if (segment.op === '&&' && !previousOk) continue
    if (segment.op === '||' && previousOk) continue
    const result = await runPipeline(segment.pipeline, session, host)
    if (result.stdout) stdoutChunks.push(result.stdout)
    if (result.stderr) stderrChunks.push(result.stderr)
    code = result.code
    session.env['?'] = String(code)
    if (result.clear) clear = true
    if (result.exit) {
      exit = true
      break
    }
  }

  return {
    stdout: stdoutChunks.reduce(append, ''),
    stderr: stderrChunks.reduce(append, ''),
    code,
    clear,
    exit,
    cwd: session.cwd,
  }
}
