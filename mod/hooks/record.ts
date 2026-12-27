// The orchestrator's record (unit-record.jsonl in the orchestrator directory), pure part: what one line holds of a
// prompt, a notice, a tool call, a reply, a check's hit and a turn's end; which units of work (sections of
// agreed-decisions.md) a call names; and the text unit_record answers. No `$`, no I/O: register.tsx hears the events and
// appends the lines. Every text goes through `clean` (inspect.ts), whole, before it is cut.

import type { SessionEntry } from '../types'
import { clean, isoSecond, matchSession, shownName } from './inspect'
import { NOTICE_PREFIX } from './notices'

export const RECORD_FILE = 'unit-record.jsonl'
/** Past this size the file is renamed (rotatedName) and a new one starts. */
export const RECORD_MAX_BYTES = 5_000_000
/** How much of the file's end a load reads for the last turn. */
export const RECORD_TAIL_BYTES = 512 * 1024

const PROMPT_CHARS = 4000
const REPLY_CHARS = 6000
const NOTICE_CHARS = 200
const FIELD_CHARS = 300
/** A text longer than this is cut before the redaction, far past every limit above. */
const RAW_CHARS = 64_000

export const UNIT_RECORD_CHARS = { default: 60_000, min: 500, max: 200_000 } as const

export const UNIT_RECORD_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    unit: { type: 'string', minLength: 1, description: 'A unit of work: a section heading of agreed-decisions.md, without "## ", exactly. Only the turns tagged with it are answered. Default: every turn.' },
    since: { type: 'string', minLength: 10, description: 'An ISO 8601 date or time (2026-12-27, or 2026-12-27T09:00:00Z): only the turns with a line at or after it.' },
    max_chars: { type: 'integer', minimum: UNIT_RECORD_CHARS.min, maximum: UNIT_RECORD_CHARS.max, description: 'The most characters answered; the newest are kept and the cut is said (default 60000).' },
  },
} as const

// ---------------------------------------------------------------- lines

export type LineKind = 'prompt' | 'notice' | 'tool' | 'reply' | 'check' | 'turn'
export type RecordLine = { time: string; turn: string; kind: LineKind; [field: string]: unknown }

/**
 * A line of the running turn with what the checks need and the file does not hold: the call's whole command and path,
 * the reply's whole text, whether a launch's prompt says it is a skill test. In memory only; absent on a line read back.
 */
export type Seen = { line: RecordLine; raw?: { command?: string; path?: string; text?: string; isSkillTest?: boolean } }

/** A text as the record holds it: redacted whole, then cut to `max` characters. */
export function recordText(value: unknown, max = FIELD_CHARS): string {
  const text = clean(String(value ?? '').slice(0, RAW_CHARS)).trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export type PromptSource = 'user' | 'notification'

/**
 * Who started the prompt, by the origin the engine stamped on it: the person's own Enter (`composer`), their phone or web
 * client (`bridge`), the program that hosts the session (`sdk`) and their Slack ping are `user`; a background task's
 * notification, a schedule, a peer, a plugin, a channel and anything the engine could not name are `notification`, as is
 * a prompt marked `isMeta`, which no person typed as it stands.
 */
export function promptSource(kind: string, isMeta: boolean): PromptSource {
  return !isMeta && ['composer', 'bridge', 'sdk', 'slack-ping'].includes(kind) ? 'user' : 'notification'
}

export const promptFields = (source: PromptSource, text: string) => ({ source, text: recordText(text, PROMPT_CHARS) })
export const replyFields = (text: string) => ({ text: recordText(text, REPLY_CHARS) })
export const checkFields = (hit: { rule: string; evidence: string }) => ({ rule: hit.rule, evidence: recordText(hit.evidence) })

/** The completion notes and the notice lines one prompt carried, each with its kind (`completion` for a note). */
export function noticeFields(notes: readonly string[], notices: readonly string[]): { notices: { kind: string; text: string }[] } {
  const told = notices.map(line => {
    const found = new RegExp(`^${NOTICE_PREFIX} ([\\w-]+): `).exec(line)
    return found === null ? { kind: 'notice', text: recordText(line, NOTICE_CHARS) } : { kind: found[1] ?? '', text: recordText(line.slice(found[0].length), NOTICE_CHARS) }
  })
  return { notices: [...notes.map(note => ({ kind: 'completion', text: recordText(note, NOTICE_CHARS) })), ...told] }
}

// ---------------------------------------------------------------- tool calls

const OWN = 'mcp__session-control__'
/** A tool's name as the record shows it: the mod's own tools without their server prefix. */
export const recordTool = (tool: string) => (tool.startsWith(OWN) ? tool.slice(OWN.length) : tool)

const READ_ONLY = new Set([
  'Read', 'Grep', 'Glob', 'LS', 'LSP', 'NotebookRead', 'ToolSearch', 'WebFetch', 'WebSearch', 'BashOutput', 'TaskOutput', 'TaskGet', 'TaskList', 'ListAgents', 'ListPeers', 'ListMcpResourcesTool', 'ReadMcpResourceTool',
  'list_sessions', 'read_result', 'worker_tail', 'session_writes', 'panel_snapshot', 'audit_state', 'turn_digest', 'list_licences', 'probe_licence_usage', 'unit_record',
])

/** Whether a call only reads, so the turn's end counts it: the tools named above, the list actions, and another server's tool that declares itself read-only. */
export function isCounted(tool: string, input: Record<string, unknown>, isReadOnly: boolean): boolean {
  if (READ_ONLY.has(tool)) return true
  if (tool === 'queue_task' || tool === 'open_point') return input.action === 'list'
  return isReadOnly && tool.startsWith('mcp__')
}

const str = (value: unknown) => (typeof value === 'string' ? value : '')
const list = (value: unknown) => (Array.isArray(value) ? value : [])

/** What each tool's line keeps of its input as given. */
const KEPT: Record<string, readonly string[]> = {
  launch_worker: ['title', 'dir', 'model', 'effort', 'section', 'resume_sid', 'session_name', 'timeout_minutes'],
  acknowledge_workers: ['session_ids', 'keep'],
  close_worker: ['session_ids', 'keep'],
  retire_workers: ['session_ids'],
  stop_worker: ['session_id'],
  record_decision: ['section', 'id'],
  archive_decisions: ['sections'],
  queue_task: ['action', 'id'],
  open_point: ['action', 'id'],
  gate_override: ['ids', 'reason'],
  Bash: ['command'],
  PowerShell: ['command'],
  Agent: ['description', 'subagent_type', 'model'],
  Task: ['description', 'subagent_type', 'model'],
  SendMessage: ['to'],
}
/** What a tool not named above keeps: the short fields that say on what it acted, never a text it carries. */
const KEPT_ELSE = ['action', 'id', 'ref', 'name', 'skill', 'task_id', 'url', 'path', 'file_path', 'to', 'recipient', 'channel', 'title', 'description', 'command'] as const

/** The compact input of a call: only what says what was done, each text redacted and cut. */
export function compactInput(tool: string, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const name of KEPT[tool] ?? (isEdit(tool) ? [] : KEPT_ELSE)) {
    const value = input[name]
    if (typeof value === 'string') out[name] = name === 'session_name' ? shownName(value) : recordText(value)
    else if (typeof value === 'number' || typeof value === 'boolean') out[name] = value
    else if (Array.isArray(value)) out[name] = value.slice(0, 50).map(one => recordText(one))
  }
  if (tool === 'launch_worker') {
    if (input.prompt !== undefined) out.prompt = true
    if (input.prompt_file !== undefined) out.prompt_file = true
  }
  if ((tool === 'close_worker' || tool === 'retire_workers') && typeof input.reviewed === 'object' && input.reviewed !== null) out.reviewed = Object.keys(input.reviewed).slice(0, 50).map(one => recordText(one))
  if (tool === 'AskUserQuestion') out.headers = list(input.questions).map(one => recordText((one as Record<string, unknown> | null)?.header))
  if (isEdit(tool)) {
    const edits = tool === 'MultiEdit' ? list(input.edits).map(one => (one ?? {}) as Record<string, unknown>) : [input]
    const size = (name: string) => edits.reduce((sum, one) => sum + str(one[name]).length, 0)
    out.file_path = recordText(editPath(input))
    if (tool === 'Edit' || tool === 'MultiEdit') out.old_chars = size('old_string')
    out.new_chars = tool === 'Write' ? str(input.content).length : tool === 'NotebookEdit' ? str(input.new_source).length : size('new_string')
  }
  return out
}

const isEdit = (tool: string) => /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)
const editPath = (input: Record<string, unknown>) => str(input.file_path) || str(input.notebook_path)

/** What a call came to: `text` the refusal's or the error's. */
export type CallOutcome = { outcome: 'ok' } | { outcome: 'denied' | 'error'; text: string }

export function callOutcome(result: { deny?: unknown; isError?: unknown; text?: unknown; result?: unknown }): CallOutcome {
  if (result.deny !== undefined) return { outcome: 'denied', text: String(result.deny) }
  if (result.isError === true) return { outcome: 'error', text: str(result.text) || str(result.result) }
  return { outcome: 'ok' }
}

/** A call's line fields and, in memory, what the checks need of it whole. */
export function toolFields(tool: string, input: Record<string, unknown>, done: CallOutcome): { fields: Record<string, unknown>; raw: NonNullable<Seen['raw']> } {
  const command = tool === 'Bash' || tool === 'PowerShell' ? str(input.command) : undefined
  const path = isEdit(tool) ? editPath(input) : undefined
  return {
    fields: { tool, input: compactInput(tool, input), outcome: done.outcome, ...(done.outcome === 'ok' ? {} : { detail: recordText(done.text) }) },
    raw: { ...(command === undefined ? {} : { command }), ...(path === undefined ? {} : { path }) },
  }
}

// ---------------------------------------------------------------- units of work

/** A section's name as the record holds it. */
export const unitName = (section: unknown) => recordText(str(section).trim().replace(/^##\s+/, ''))

/** The sections a call names itself: a launch's, a decision's, those archived. */
export function namedUnits(tool: string, input: Record<string, unknown>): string[] {
  const sections = tool === 'launch_worker' || tool === 'record_decision' ? [input.section] : tool === 'archive_decisions' ? list(input.sections) : []
  return sections.map(unitName).filter(one => one !== '')
}

/** The session ids a worker tool names. */
export function namedSessions(tool: string, input: Record<string, unknown>): string[] {
  const ids =
    tool === 'launch_worker'
      ? [input.resume_sid]
      : /^(stop_worker|read_result|worker_tail|session_writes)$/.test(tool)
        ? [input.session_id]
        : /^(acknowledge_workers|retire_workers|close_worker)$/.test(tool)
          ? list(input.session_ids)
          : []
  return ids.map(str).filter(one => one !== '')
}

/** The sections of the registry entries the ids name; an entry launched without one has none. */
export function sessionUnits(entries: readonly SessionEntry[], ids: readonly string[]): string[] {
  return ids.flatMap(id => {
    const found = matchSession(entries, id)
    const unit = 'entry' in found ? unitName(found.entry.section) : ''
    return unit === '' ? [] : [unit]
  })
}

/**
 * The sections of the sessions the completion notes tell of. A note is `<title>: <summary>`, so its entry is the one with
 * the longest title it starts with, and of several with that title the one that ended last.
 */
export function noteUnits(entries: readonly SessionEntry[], notes: readonly string[]): string[] {
  return notes.flatMap(note => {
    const best = entries
      .map(entry => ({ entry, who: typeof entry.title === 'string' ? clean(entry.title) : String(entry.session_id ?? '').slice(0, 8) }))
      .filter(one => one.who !== '' && note.startsWith(`${one.who}: `))
      .sort((a, b) => b.who.length - a.who.length || Number(b.entry.ended_at ?? 0) - Number(a.entry.ended_at ?? 0))[0]
    const unit = unitName(best?.entry.section)
    return unit === '' ? [] : [unit]
  })
}

/** The closing line's fields; `lines` counts every line of the turn, this one too. */
export function turnFields(turn: { named: readonly string[]; reads: Readonly<Record<string, number>>; written: number }, before: readonly string[]) {
  const units = [...new Set(turn.named)]
  return { units: units.length > 0 ? units : [...before], inherited: units.length === 0, reads: { ...turn.reads }, lines: turn.written + 1 }
}

// ---------------------------------------------------------------- the file

/** `unit-record-<UTC date>.jsonl`; the second of a day and later `-2`, `-3`. */
export const rotatedName = (ms: number, count: number) => `unit-record-${new Date(ms).toISOString().slice(0, 10)}${count > 1 ? `-${count}` : ''}.jsonl`

/** The rotated files among a directory's names, oldest first. */
export function rotatedFiles(names: readonly string[]): string[] {
  const parts = (name: string) => /^unit-record-(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.jsonl$/.exec(name)
  return names
    .flatMap(name => {
      const found = parts(name)
      return found === null ? [] : [{ name, date: found[1] ?? '', count: Number(found[2] ?? 1) }]
    })
    .sort((a, b) => (a.date === b.date ? a.count - b.count : a.date < b.date ? -1 : 1))
    .map(one => one.name)
}

const KINDS: ReadonlySet<unknown> = new Set<LineKind>(['prompt', 'notice', 'tool', 'reply', 'check', 'turn'])

/** The record lines of a text; a torn or foreign line is passed over. */
export function parseRecord(text: string): RecordLine[] {
  return text.split('\n').flatMap(row => {
    if (row === '') return []
    try {
      const line = JSON.parse(row) as RecordLine | null
      return line !== null && typeof line.time === 'string' && typeof line.turn === 'string' && KINDS.has(line.kind) ? [line] : []
    } catch {
      return []
    }
  })
}

const unitsOfLine = (line: RecordLine) => (line.kind === 'tool' ? namedUnits(String(line.tool), (line.input ?? {}) as Record<string, unknown>) : [])
const closedUnits = (line: RecordLine | undefined) => list(line?.units).filter((one): one is string => typeof one === 'string')

/** Where the record stood when its last line was written: the units of the last closed turn, and the lines of a turn left open. */
export function lastTurn(lines: readonly RecordLine[]): { units: string[]; open?: { id: string; lines: RecordLine[]; named: string[] } } {
  const closed = lines.findLast(one => one.kind === 'turn')
  const units = closedUnits(closed)
  const last = lines.at(-1)
  if (last === undefined || last.kind === 'turn') return { units }
  const open = lines.filter(one => one.turn === last.turn)
  return { units, open: { id: last.turn, lines: open, named: open.flatMap(unitsOfLine) } }
}

// ---------------------------------------------------------------- unit_record

const flat = (value: unknown, max = FIELD_CHARS) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
const SHOWN_CHARS = 600

/** One record line as unit_record shows it. */
function shownLine(line: RecordLine): string {
  const head = `${line.time.slice(11, 19)} ${line.kind}`
  if (line.kind === 'prompt') return `${head} ${String(line.source)}: ${flat(line.text, SHOWN_CHARS)}`
  if (line.kind === 'reply') return `${head}: ${flat(line.text, SHOWN_CHARS)}`
  if (line.kind === 'check') return `${head} ${String(line.rule)}: ${flat(line.evidence)}`
  if (line.kind === 'notice') return `${head}: ${list(line.notices).map(one => `${String((one as Record<string, unknown>).kind)}: ${flat((one as Record<string, unknown>).text)}`).join(' | ')}`
  if (line.kind === 'turn') {
    const reads = Object.entries((line.reads ?? {}) as Record<string, unknown>).map(([tool, count]) => `${tool} ${String(count)}`)
    return `${head} closed: ${String(line.lines)} lines${reads.length === 0 ? '' : `; read-only calls: ${reads.join(', ')}`}`
  }
  const input = Object.entries((line.input ?? {}) as Record<string, unknown>).map(([name, value]) => `${name}=${flat(Array.isArray(value) ? value.join(', ') : value)}`)
  return `${head} ${[String(line.tool), ...input].join(' ')} -> ${String(line.outcome)}${line.detail === undefined ? '' : `: ${flat(line.detail)}`}`
}

/** The running turn as the module holds it: its units so far, which no closing line tells yet. */
export type LiveTurn = { id: string; units: string[]; isInherited: boolean }

/** unit_record's answer: the turns asked for, oldest first, each under a line of its own; cut from the start past `maxChars`. */
export function unitRecordText(lines: readonly RecordLine[], asked: { unit?: string; sinceMs?: number; maxChars: number; live?: LiveTurn }): string {
  const turns = new Map<string, RecordLine[]>()
  for (const line of lines) {
    const own = turns.get(line.turn)
    if (own === undefined) turns.set(line.turn, [line])
    else own.push(line)
  }
  const wanted = asked.unit === undefined ? undefined : unitName(asked.unit)
  const seen = new Set<string>()
  const out: string[] = []
  let before: string[] = []
  let count = 0
  for (const [id, own] of turns) {
    const closing = own.findLast(one => one.kind === 'turn')
    const named = [...new Set(own.flatMap(unitsOfLine))]
    const live = asked.live?.id === id ? asked.live : undefined
    const units = closing !== undefined ? closedUnits(closing) : (live?.units ?? (named.length > 0 ? named : before))
    const isInherited = closing !== undefined ? closing.inherited === true : (live?.isInherited ?? named.length === 0)
    before = units
    for (const unit of units) seen.add(unit)
    if (wanted !== undefined && !units.includes(wanted)) continue
    if (asked.sinceMs !== undefined && !own.some(one => Date.parse(one.time) >= (asked.sinceMs as number))) continue
    count++
    out.push(`--- turn ${id} ${own[0]?.time.slice(0, 19) ?? ''}Z units: ${units.length === 0 ? 'none' : units.join('; ')}${isInherited && units.length > 0 ? ' (inherited)' : ''}${closing === undefined ? ' (not closed)' : ''}`, ...own.map(shownLine))
  }
  const scope = `${wanted === undefined ? '' : ` of unit "${wanted}"`}${asked.sinceMs === undefined ? '' : ` since ${isoSecond(asked.sinceMs)}`}`
  if (count === 0) return `No recorded turn${scope}.${wanted === undefined || seen.size === 0 ? '' : ` Units in the record: ${[...seen].slice(-30).join('; ')}`}`
  const body = out.join('\n')
  const head = `${count} recorded ${count === 1 ? 'turn' : 'turns'}${scope}, oldest first, times UTC.`
  if (head.length + 1 + body.length <= asked.maxChars) return `${head}\n${body}`
  // Room for the two lines that head a cut answer; the cut falls on a line's start.
  const from = Math.max(0, body.length - Math.max(0, asked.maxChars - head.length - 80))
  const start = body.indexOf('\n', from)
  const kept = start < 0 || start === body.length - 1 ? body.slice(from) : body.slice(start + 1)
  return `${head}\n[cut from the start: ${body.length - kept.length} of ${body.length} characters not shown]\n${kept}`
}
