import type { Command } from './types'

const registry = new Map<string, Command>()

export function registerCommands(commands: Command[]) {
  for (const command of commands) registry.set(command.name, command)
}

export function getCommand(name: string): Command | undefined {
  return registry.get(name)
}

export function allCommands(): Command[] {
  return [...registry.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function commandsByGroup(): Record<string, Command[]> {
  const groups: Record<string, Command[]> = {}
  for (const command of allCommands()) {
    if (!groups[command.group]) groups[command.group] = []
    groups[command.group].push(command)
  }
  return groups
}
