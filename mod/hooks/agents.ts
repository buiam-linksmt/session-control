// The in-session agents of the orchestrator (the Agent calls of its main loop) as the panel, list_sessions and
// panel_snapshot list them, pure part: the rows kept in the `agents` atom and their text. register.tsx hears the calls,
// the task notifications (their <task-id> is the agent's id) and the turn's end. No `$`, no I/O.

import type { AgentRow, AgentUsage } from '../types'
import { formatAge } from './core'
import { clean } from './inspect'

/** The most rows kept, those that left the panel included (a SendMessage to such an agent brings its row back). */
const AGENTS_KEPT = 50

const record = (value: unknown) => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {})
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)

/** The rows the panel shows. */
export const shownAgents = (rows: readonly AgentRow[]) => rows.filter(row => row.state !== 'gone')

/** An Agent call as it starts: a running row under the call's own id until the answer names the agent's. */
export function agentStarted(rows: readonly AgentRow[], callId: string, input: Record<string, unknown>): AgentRow[] {
  const name = text(input.name)
  return [...rows.filter(row => row.id !== callId), { id: callId, description: text(input.description) || '(no description)', state: 'running' as const, ...(name === '' ? {} : { name }) }].slice(-AGENTS_KEPT)
}

/**
 * An Agent call's answer: an agent launched in the background runs on under its own id; one that ended has returned with
 * the usage its result gives; a refused call started none.
 */
export function agentAnswered(rows: readonly AgentRow[], callId: string, answer: { deny?: unknown; result?: unknown }): AgentRow[] {
  if (answer.deny !== undefined) return rows.filter(row => row.id !== callId)
  const result = record(answer.result)
  const id = text(result.agentId) || text(result.taskId) || callId
  const isRunning = result.status === 'async_launched' || result.status === 'remote_launched'
  const usage = usageOf(count(result.totalTokens), count(result.totalToolUseCount), count(result.totalDurationMs))
  return rows.map(row => (row.id !== callId ? row : { ...row, id, ...(isRunning ? {} : { state: 'returned' as const, ...(usage === undefined ? {} : { usage }) }) }))
}

/** A row for its next run: the usage of the run before is not this one's. */
function withoutUsage(row: AgentRow): AgentRow {
  const { usage: _usage, ...rest } = row
  return rest
}

/** A message sent to an agent, by its id or its name, sets it running again. */
export function agentResumed(rows: readonly AgentRow[], to: string): AgentRow[] {
  const id = (rows.find(row => row.id === to) ?? rows.findLast(row => row.name === to))?.id
  return rows.map(row => (row.id === id ? { ...withoutUsage(row), state: 'running' as const } : row))
}

/** A task notification: the agent it names has returned, with the usage it tells; one that names no agent changes nothing. */
export function agentNotified(rows: readonly AgentRow[], taskId: string, notification: string): AgentRow[] {
  // The report stands before the usage and may hold any text: the last block counts.
  const block = notification.slice(Math.max(0, notification.lastIndexOf('<usage>')))
  const tag = (name: string) => {
    const found = new RegExp(`<${name}>(\\d+)</${name}>`).exec(block)?.[1]
    return found === undefined ? undefined : Number(found)
  }
  const usage = usageOf(tag('subagent_tokens'), tag('tool_uses'), tag('duration_ms'))
  return rows.map(row => (row.id === taskId ? { ...withoutUsage(row), state: 'returned' as const, ...(usage === undefined ? {} : { usage }) } : row))
}

/** The main turn's end: every returned agent's result has been received, so its row leaves the panel. */
export const agentsAfterTurn = (rows: readonly AgentRow[]): AgentRow[] => rows.map(row => (row.state === 'returned' ? { ...row, state: 'gone' as const } : row))

function usageOf(tokens: number | undefined, toolUses: number | undefined, durationMs: number | undefined): AgentUsage | undefined {
  const usage = { ...(tokens === undefined ? {} : { tokens }), ...(toolUses === undefined ? {} : { toolUses }), ...(durationMs === undefined ? {} : { durationMs }) }
  return Object.keys(usage).length === 0 ? undefined : usage
}

/** One agent's line: its task, its state and, once returned, the usage its result gave. */
export function agentRowText({ description, state, usage }: AgentRow): string {
  const flat = clean(description).replace(/\s+/g, ' ').trim()
  const used = [
    ...(usage?.tokens === undefined ? [] : [`${usage.tokens} tokens`]),
    ...(usage?.toolUses === undefined ? [] : [`${usage.toolUses} tool ${usage.toolUses === 1 ? 'use' : 'uses'}`]),
    ...(usage?.durationMs === undefined ? [] : [formatAge(usage.durationMs / 1000)]),
  ]
  return `agent: ${flat.length > 100 ? `${flat.slice(0, 99)}…` : flat} | ${state}${used.length === 0 ? '' : ` | ${used.join(', ')}`}`
}
