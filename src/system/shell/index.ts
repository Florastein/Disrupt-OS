import { registerCommands } from './registry'
import { fsCommands } from './commands/fs'
import { textCommands } from './commands/text'
import { systemCommands } from './commands/system'
import { netCommands } from './commands/net'
import { collabCommands } from './commands/collab'

registerCommands([
  ...fsCommands,
  ...textCommands,
  ...systemCommands,
  ...netCommands,
  ...collabCommands,
])

export { runShell } from './executor'
export { allCommands, commandsByGroup, getCommand } from './registry'
export type { ExecResult, ShellHost, ShellSession, Command } from './types'
