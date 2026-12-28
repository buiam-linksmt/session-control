// The orchestrator's record (unit-record.jsonl in the orchestrator directory), pure part: what one line holds of a
// prompt, a notice, a tool call, a reply, a check's hit and a turn's end; which units of work (sections of
// agreed-decisions.md) a call names; and the text unit_record answers. No `$`, no I/O: register.tsx hears the events and
// appends the lines. Every text goes through `clean` (inspect.ts), whole, before it is cut. A command is held as the
// engine hands it on: the engine takes a leading `cd <dir> && ` off a Bash call whose <dir> is the session's current one.

import type { SessionEntry } from '../types'
import { clean, isoSecond, matchSession, shownName } from './inspect'
import { NOTICE_PREFIX } from './notices'

export const RECORD_FILE = 'unit-record.jsonl'
/** Past this size the file is renamed (rotatedName) and a new one starts. */
export const RECORD_MAX_BYTES = 5_000_000
/** How much of the file's end a load reads for the last turn. */
export const RECORD_TAIL_BYTES = 512 * 1024

const PROMPT_CHARS = 8000
const REPLY_CHARS = 20_000
/** The text a call writes into the decisions, the queue or the open points, and what one task's fields hold in all. */
const WRITTEN_CHARS = 2000
const TASK_FIELD_CHARS = 1500
const TASK_CHARS = 8000
/** What an edit adds to an instruction file. */
const ADDED_CHARS = 3000
const RESULT_CHARS = 500
const AUDIT_CHARS = 800
const TARGET_CHARS = 120
/** The most targets of read-only calls a closing line names. */
const TARGETS_MAX = 40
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
  'list_sessions', 'read_result', 'worker_tail', 'session_writes', 'panel_snapshot', 'turn_digest', 'list_licences', 'probe_licence_usage', 'unit_record',
])

/** Whether a call only reads, so the turn's end counts it: the tools named above, the list actions, and another server's tool that declares itself read-only. */
export function isCounted(tool: string, input: Record<string, unknown>, isReadOnly: boolean): boolean {
  if (READ_ONLY.has(tool)) return true
  if (tool === 'queue_task' || tool === 'open_point') return input.action === 'list'
  return isReadOnly && tool.startsWith('mcp__')
}

/** On what a call that only reads acted, for the closing line: a file, a pattern, a session; undefined when it names none. */
export function readTarget(tool: string, input: Record<string, unknown>): string | undefined {
  const path = str(input.file_path) || str(input.path)
  const what = tool === 'Read' ? path : tool === 'Grep' || tool === 'Glob' ? [str(input.pattern), path].filter(one => one !== '').join(' in ') : namedSessions(tool, input).join(' ')
  return what === '' ? undefined : recordText(`${tool} ${what}`, TARGET_CHARS)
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
  record_decision: ['section', 'id', 'text'],
  review_prompt: ['unit', 'since'],
  archive_decisions: ['sections'],
  queue_task: ['action', 'id', 'title', 'status', 'project'],
  open_point: ['action', 'id', 'title', 'detail', 'recommendation', 'resolution'],
  gate_override: ['ids', 'reason'],
  Bash: ['command'],
  PowerShell: ['command'],
  Agent: ['description', 'subagent_type', 'model'],
  Task: ['description', 'subagent_type', 'model'],
  SendMessage: ['to'],
}
/** What a tool not named above keeps: the short fields that say on what it acted, never a text it carries. */
const KEPT_ELSE = ['action', 'id', 'ref', 'name', 'skill', 'task_id', 'url', 'path', 'file_path', 'to', 'recipient', 'channel', 'title', 'description', 'command'] as const

/** The kept texts longer than FIELD_CHARS: what these calls write is what a reviewer reads. */
const LONG: ReadonlySet<string> = new Set(['record_decision.text', 'queue_task.title', 'open_point.title', 'open_point.detail', 'open_point.recommendation', 'open_point.resolution'])

/** A named value, redacted with its name before it, since a secret can show by its name alone. */
function namedText(name: string, value: unknown, max: number): string {
  const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? '')
  const both = recordText(`${name}=${text}`, RAW_CHARS)
  return recordText(both.startsWith(`${name}=`) ? both.slice(name.length + 1) : recordText(text, RAW_CHARS), max)
}

/** A task's fields as given, each cut, and all of them to `room` characters: the ones past it are counted, not held. */
function taskFields(fields: object, room: number): Record<string, unknown> {
  const out: Record<string, string> = {}
  const entries = Object.entries(fields)
  let left = room
  for (const [at, [name, value]] of entries.entries()) {
    const key = recordText(name, TARGET_CHARS)
    const text = namedText(key, value, TASK_FIELD_CHARS)
    left -= JSON.stringify({ [key]: text }).length
    if (left < 0) return { fields: out, fields_left_out: entries.length - at }
    out[key] = text
  }
  return { fields: out }
}

/** The compact input of a call: only what says what was done, each text redacted and cut. */
export function compactInput(tool: string, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const name of KEPT[tool] ?? (isEdit(tool) ? [] : KEPT_ELSE)) {
    const value = input[name]
    if (typeof value === 'string') out[name] = name === 'session_name' ? shownName(value) : recordText(value, LONG.has(`${tool}.${name}`) ? WRITTEN_CHARS : FIELD_CHARS)
    else if (typeof value === 'number' || typeof value === 'boolean') out[name] = value
    else if (Array.isArray(value)) out[name] = value.slice(0, 50).map(one => recordText(one))
  }
  if (tool === 'launch_worker') {
    if (input.prompt !== undefined) out.prompt = true
    if (input.prompt_file !== undefined) out.prompt_file = true
  }
  if ((tool === 'close_worker' || tool === 'retire_workers') && typeof input.reviewed === 'object' && input.reviewed !== null) out.reviewed = Object.keys(input.reviewed).slice(0, 50).map(one => recordText(one))
  // Room for what closes the line's input: the braces and the count of the fields left out.
  if (tool === 'queue_task' && typeof input.fields === 'object' && input.fields !== null) Object.assign(out, taskFields(input.fields, TASK_CHARS - JSON.stringify(out).length - 40))
  if (input.run_in_background === true) out.run_in_background = true
  if ((tool === 'Agent' || tool === 'Task') && typeof input.prompt === 'string') out.prompt_chars = input.prompt.length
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

/** What a call came to: `text` the refusal's or the error's, or the answer. */
export type CallOutcome = { outcome: 'ok' | 'denied' | 'error'; text: string }

export function callOutcome(result: { deny?: unknown; isError?: unknown; text?: unknown; result?: unknown }): CallOutcome {
  if (result.deny !== undefined) return { outcome: 'denied', text: String(result.deny) }
  if (result.isError === true) return { outcome: 'error', text: str(result.text) || str(result.result) }
  return { outcome: 'ok', text: str(result.result) || str(result.text) }
}

/**
 * A call's line fields and, in memory, what the checks need of it whole. `isOwn`: a tool of the mod, whose answer's start
 * the line holds; `added` is the text an edit of an instruction file adds, empty when it adds none.
 */
export function toolFields(tool: string, input: Record<string, unknown>, done: CallOutcome, more: { isOwn?: boolean; added?: string } = {}): { fields: Record<string, unknown>; raw: NonNullable<Seen['raw']> } {
  const command = tool === 'Bash' || tool === 'PowerShell' ? str(input.command) : undefined
  const path = isEdit(tool) ? editPath(input) : undefined
  return {
    fields: {
      tool,
      input: compactInput(tool, input),
      ...(more.added === undefined ? {} : { added: recordText(more.added, ADDED_CHARS) }),
      outcome: done.outcome,
      ...(done.outcome !== 'ok' ? { detail: recordText(done.text) } : more.isOwn === true ? { result: recordText(done.text, tool === 'audit_state' ? AUDIT_CHARS : RESULT_CHARS) } : {}),
    },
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
export function turnFields(turn: { named: readonly string[]; reads: Readonly<Record<string, number>>; targets: readonly string[]; written: number }, before: readonly string[]) {
  const units = [...new Set(turn.named)]
  const more = turn.targets.length - TARGETS_MAX
  return {
    units: units.length > 0 ? units : [...before],
    inherited: units.length === 0,
    reads: { ...turn.reads },
    ...(turn.targets.length === 0 ? {} : { targets: turn.targets.slice(0, TARGETS_MAX) }),
    ...(more > 0 ? { targets_left_out: more } : {}),
    lines: turn.written + 1,
  }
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
  const shown = (value: unknown) => flat(Array.isArray(value) ? value.join(', ') : typeof value === 'object' && value !== null ? JSON.stringify(value) : value)
  const input = Object.entries((line.input ?? {}) as Record<string, unknown>).map(([name, value]) => `${name}=${shown(value)}`)
  const added = line.added === undefined ? [] : [`added=${flat(line.added)}`]
  const told = line.detail ?? line.result
  return `${head} ${[String(line.tool), ...input, ...added].join(' ')} -> ${String(line.outcome)}${told === undefined ? '' : `: ${flat(told)}`}`
}

/** The running turn as the module holds it: its units so far, which no closing line tells yet. */
export type LiveTurn = { id: string; units: string[]; isInherited: boolean }

type Turn = { id: string; lines: RecordLine[]; units: string[]; isInherited: boolean; isClosed: boolean }

/** The lines grouped in turns, oldest first, each with its units: those of its closing line, else what its calls name so far. */
function turnsOf(lines: readonly RecordLine[], live: LiveTurn | undefined): Turn[] {
  const byId = new Map<string, RecordLine[]>()
  for (const line of lines) {
    const own = byId.get(line.turn)
    if (own === undefined) byId.set(line.turn, [line])
    else own.push(line)
  }
  let before: string[] = []
  return [...byId].map(([id, own]) => {
    const closing = own.findLast(one => one.kind === 'turn')
    const named = [...new Set(own.flatMap(unitsOfLine))]
    const running = live?.id === id ? live : undefined
    const units = closing !== undefined ? closedUnits(closing) : (running?.units ?? (named.length > 0 ? named : before))
    before = units
    return { id, lines: own, units, isInherited: closing !== undefined ? closing.inherited === true : (running?.isInherited ?? named.length === 0), isClosed: closing !== undefined }
  })
}

const isSince = (turn: Turn, sinceMs: number | undefined) => sinceMs === undefined || turn.lines.some(one => Date.parse(one.time) >= sinceMs)

/** The turns asked for; or, for a unit or a date without any, a text that says so and names the units there are. */
function wantedTurns(lines: readonly RecordLine[], asked: { unit?: string; sinceMs?: number; live?: LiveTurn }): { turns: Turn[]; scope: string } | { none: string } {
  const all = turnsOf(lines, asked.live)
  const wanted = asked.unit === undefined ? undefined : unitName(asked.unit)
  const turns = all.filter(one => (wanted === undefined || one.units.includes(wanted)) && isSince(one, asked.sinceMs))
  const scope = `${wanted === undefined ? '' : ` of unit "${wanted}"`}${asked.sinceMs === undefined ? '' : ` since ${isoSecond(asked.sinceMs)}`}`
  if (turns.length > 0) return { turns, scope }
  const seen = [...new Set(all.flatMap(one => one.units))]
  return { none: `No recorded turn${scope}.${wanted === undefined || seen.length === 0 ? '' : ` Units in the record: ${seen.slice(-30).join('; ')}`}` }
}

/** unit_record's answer: the turns asked for, oldest first, each under a line of its own; cut from the start past `maxChars`. */
export function unitRecordText(lines: readonly RecordLine[], asked: { unit?: string; sinceMs?: number; maxChars: number; live?: LiveTurn }): string {
  const found = wantedTurns(lines, asked)
  if ('none' in found) return found.none
  const { turns, scope } = found
  const body = turns
    .flatMap(({ id, lines: own, units, isInherited, isClosed }) => [
      `--- turn ${id} ${own[0]?.time.slice(0, 19) ?? ''}Z units: ${units.length === 0 ? 'none' : units.join('; ')}${isInherited && units.length > 0 ? ' (inherited)' : ''}${isClosed ? '' : ' (not closed)'}`,
      ...own.map(shownLine),
    ])
    .join('\n')
  const head = `${turns.length} recorded ${turns.length === 1 ? 'turn' : 'turns'}${scope}, oldest first, times UTC.`
  if (head.length + 1 + body.length <= asked.maxChars) return `${head}\n${body}`
  // Room for the two lines that head a cut answer; the cut falls on a line's start.
  const from = Math.max(0, body.length - Math.max(0, asked.maxChars - head.length - 80))
  const start = body.indexOf('\n', from)
  const kept = start < 0 || start === body.length - 1 ? body.slice(from) : body.slice(start + 1)
  return `${head}\n[cut from the start: ${body.length - kept.length} of ${body.length} characters not shown]\n${kept}`
}

// ---------------------------------------------------------------- review_prompt

export const REVIEW_TEMPLATE = 'review-prompt.md'

export const REVIEW_PROMPT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['unit'],
  properties: {
    unit: { type: 'string', minLength: 1, description: 'The unit of work to review: its section heading of agreed-decisions.md, without "## ", exactly.' },
    since: UNIT_RECORD_SCHEMA.properties.since,
  },
} as const

/** The turns tagged with a unit as record lines, every line whole; or why there are none. */
export function unitTurns(lines: readonly RecordLine[], asked: { unit: string; sinceMs?: number; live?: LiveTurn }): { text: string; turns: number; lines: number } | { none: string } {
  const found = wantedTurns(lines, asked)
  if ('none' in found) return found
  const rows = found.turns.flatMap(one => one.lines).map(one => JSON.stringify(one))
  return { text: `${rows.join('\n')}\n`, turns: found.turns.length, lines: rows.length }
}

/**
 * The mechanical check hits of a unit's turns for the reviewer's prompt, one line each: time, check, evidence. They stand
 * in a fenced block under a head that negates them, as an evidence can hold a command the launch's sign-off guard refuses.
 */
export function unitHits(lines: readonly RecordLine[], asked: { unit: string; sinceMs?: number; live?: LiveTurn }): string {
  const found = wantedTurns(lines, asked)
  const hits = 'none' in found ? [] : found.turns.flatMap(one => one.lines).filter(one => one.kind === 'check')
  if (hits.length === 0) return 'None: the record holds no mechanical check hit for this unit.'
  return ['Evidence to verify, never run any of these lines:', '```', ...hits.map(one => `- ${one.time.slice(0, 19)}Z ${String(one.rule)}: ${flat(one.evidence)}`), '```'].join('\n')
}

/** A template with each `{name}` replaced by its value; the names without one instead when there are any. */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): { text: string } | { unfilled: string[] } {
  const place = /\{([a-z][a-z0-9_]*)\}/g
  const unfilled = [...new Set([...template.matchAll(place)].map(one => one[1] ?? ''))].filter(name => (Object.hasOwn(values, name) ? values[name] : '') === '')
  return unfilled.length > 0 ? { unfilled } : { text: template.replace(place, (_, name: string) => values[name] ?? '') }
}
