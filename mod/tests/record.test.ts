// The orchestrator's record (record.ts, record-checks.ts and their wiring in register.tsx): the whole plugin on
// mock-world.ts, then the pure parts. No session is started and no model asked.

import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { commandsOf } from '../hooks/guard'
import { editedText } from '../hooks/gate'
import { signoffLint } from '../hooks/lint'
import { RECORD_MAX_BYTES, callOutcome, compactInput, fillTemplate, isCounted, lastTurn, noteUnits, noticeFields, parseRecord, promptFields, promptSource, readTarget, recordText, replyFields, rotatedFiles, rotatedName, toolFields, turnFields, unitHits, unitRecordText } from '../hooks/record'
import type { RecordLine, Seen } from '../hooks/record'
import { directWork, helperByHand, isGitChange, launchNoSection, manyOwnCommands, offerEnding, statusBlock, turnChecks, twoQuestions } from '../hooks/record-checks'
import type { CheckPlaces } from '../hooks/record-checks'
import { HOME, OPTIONS, ORCH, REGISTRY, mockWorld, seedLiveWorker } from './mock-world'
import type { World } from './mock-world'
import { echoPrompt, seedOrch, startOrch, storeOf } from './notice-kit'

declare const setTimeout: (done: (value?: unknown) => void, ms: number) => void
const RECORDED = { ...OPTIONS, instructionGate: false }
const RECORD = `${ORCH}/unit-record.jsonl`
const SID = 'aaaaaaaa-0000-4000-8000-000000000001'
const OTHER = 'bbbbbbbb-0000-4000-8000-000000000002'
/** A made-up token of a shape the redaction knows; assembled, so no scanner takes this file for a leak. */
const TOKEN = ['ghp', 'Ab3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5'].join('_')

const finished = (sid: string, title: string, section?: string) => ({ title, session_id: sid, config_dir: `${HOME}/.claude`, cwd: '/w/work', model: 'haiku', effort: 'low', reported: true, outcome: { kind: 'clean', summary: 'done' }, ...(section === undefined ? {} : { section }) })

function setup(on: On, entries: Record<string, unknown>[] = []): World {
  const world = mockWorld(on)
  storeOf(on)
  echoPrompt(on)
  on('turn.complete', ($, e) => ({ text: e.answer }))
  seedOrch(world, { entries, queue: [], points: [] })
  world.files.set(`${ORCH}/agreed-decisions.md`, '# Agreed decisions\n\n## Alpha unit\nalpha-1. One.\n\n## Beta unit\nbeta-1. Two.\n')
  return world
}

type Answer = { result?: string; deny?: string }
const call = ($: Engine, tool: string, input: object = {}) => $.tool.call({ tool, ...input } as never) as Promise<Answer>
const own = ($: Engine, tool: string, input: object = {}) => call($, `mcp__session-control__${tool}`, input)
const say = ($: Engine, text: string, kind = 'composer') => $.prompt.submit({ text, wait: false, origin: { kind } } as never)
const end = ($: Engine, answer = '', agentId?: string) =>
  $.turn.complete({ answer, reason: 'answer', durationMs: 1, isAborted: false, turnId: 't', ...(agentId === undefined ? {} : { agentId }) } as never)
const linesOf = (world: World) => parseRecord(world.files.get(RECORD) ?? '')
const kinds = (world: World) => linesOf(world).map(one => one.kind)
const last = (world: World) => linesOf(world).at(-1) as RecordLine

describe('the lines', () => {
  test('a turn: the prompt, each call, the reply and the closing line, with these fields and no other', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, 'Start the work')
    await call($, 'Bash', { command: 'git status', description: 'Show state' })
    // Written when the call answered, before the turn ends.
    expect(kinds(world)).toEqual(['prompt', 'tool'])
    await call($, 'Edit', { file_path: `${ORCH}/README.md`, old_string: 'abc', new_string: 'abcdef' })
    await end($, 'Done.')
    const lines = linesOf(world)
    const { time, turn } = lines[0] as RecordLine
    expect(time).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/)
    expect(lines).toEqual([
      { time, turn, kind: 'prompt', source: 'user', text: 'Start the work' },
      { time, turn, kind: 'tool', tool: 'Bash', input: { command: 'git status' }, outcome: 'ok' },
      { time, turn, kind: 'tool', tool: 'Edit', input: { file_path: `${ORCH}/README.md`, old_chars: 3, new_chars: 6 }, outcome: 'ok' },
      { time, turn, kind: 'reply', text: 'Done.' },
      { time, turn, kind: 'turn', units: [], inherited: true, reads: {}, lines: 5 },
    ])
  })

  test('a notification is told from a typed prompt; its notices and completions are one line with their kinds', { options: RECORDED }, async ($, on) => {
    const world = setup(on, [finished(SID, 'Alpha work', 'Alpha unit')])
    await startOrch($)
    await world.clock.advance(5000)
    await say($, 'a schedule fired', 'scheduled-trigger')
    await end($, 'Noted.')
    const [prompt, notice] = linesOf(world)
    expect(prompt).toMatchObject({ kind: 'prompt', source: 'notification' })
    expect(Object.keys(notice as object)).toEqual(['time', 'turn', 'kind', 'notices'])
    expect(notice?.notices).toMatchObject([{ kind: 'finished-open' }, { kind: 'retire-due' }])
  })

  test('a refusal by the mod itself and an error of the tool are told with their text', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('tool.call', { tool: 'Fails' } as never, (() => ({ isError: true, result: 'x', text: `no such thing ${'y'.repeat(500)}` })) as never)
    await startOrch($)
    await say($, 'go')
    const refused = await call($, 'Bash', { command: 'git -C /w/work reset --hard' })
    expect(refused.deny).toContain('sign-off guard')
    await own($, 'stop_worker', { session_id: SID, reason: 'wrong' })
    await call($, 'Fails', { id: 'f1', body: 'long text' })
    const [, bash, stop, fails] = linesOf(world)
    expect(bash).toMatchObject({ tool: 'Bash', outcome: 'denied' })
    expect(String(bash?.detail)).toContain('sign-off guard')
    expect(stop).toMatchObject({ tool: 'stop_worker', input: { session_id: SID }, outcome: 'denied' })
    expect(fails).toMatchObject({ tool: 'Fails', input: { id: 'f1' }, outcome: 'error' })
    expect(String(fails?.detail).length).toBe(300)
  })

  test('no secret reaches the file: a prompt, a command, a refusal and a reply holding a token', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, `use ${TOKEN} for it`)
    await call($, 'Bash', { command: `curl -H "Authorization: Bearer ${TOKEN}" https://x.test && API_TOKEN=${TOKEN} run` })
    await call($, 'Bash', { command: `git push --force https://u:${TOKEN}@x.test/r` })
    await end($, `The token is ${TOKEN}.\n\nVuoi che usi ${TOKEN}?`)
    const text = world.files.get(RECORD) ?? ''
    expect(text).not.toContain(TOKEN)
    expect(text).not.toContain(TOKEN.slice(4, 24))
    expect(text).toContain('[redacted]')
    expect(kinds(world)).toEqual(['prompt', 'tool', 'tool', 'reply', 'check', 'turn'])
  })

  test('calls that only read are counted in the closing line, not written', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('tool.call', { tool: /^(Read|Grep|ToolSearch)$/ } as never, (() => ({ result: 'x' })) as never)
    on('tool.call', { tool: 'mcp__other__look' } as never, (() => ({ result: 'x', isReadOnly: true })) as never)
    await startOrch($)
    await say($, 'look')
    await call($, 'Read', { file_path: '/x' })
    await call($, 'Read', { file_path: '/y' })
    await call($, 'ToolSearch', { query: 'x' })
    await call($, 'mcp__other__look')
    await own($, 'queue_task', { action: 'list' })
    await own($, 'panel_snapshot')
    await end($)
    expect(kinds(world)).toEqual(['prompt', 'turn'])
    expect(last(world).reads).toEqual({ Read: 2, ToolSearch: 1, mcp__other__look: 1, queue_task: 1, panel_snapshot: 1 })
  })

  test("a subagent's calls and its turn's end are absent; the call that started it is there", { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('tool.call', { tool: 'Agent' } as never, (() => ({ result: 'x' })) as never)
    await startOrch($)
    await say($, 'delegate')
    await call($, 'Agent', { description: 'Read things', subagent_type: 'Explore', model: 'haiku', prompt: 'SECRET PLAN' })
    await call($, 'Bash', { command: 'ls', agentId: 'agent-1' })
    await end($, 'sub answer', 'agent-1')
    expect(linesOf(world).slice(1)).toMatchObject([{ kind: 'tool', tool: 'Agent', input: { description: 'Read things', subagent_type: 'Explore', model: 'haiku' } }])
    expect(world.files.get(RECORD)).not.toContain('SECRET PLAN')
  })

  test("a launch keeps what it was, never its prompt; the mod's own Bash call is not recorded", { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    world.launch = { cwd: '/w/work', sid: SID, isFound: true }
    await startOrch($)
    await say($, 'launch')
    const launched = await own($, 'launch_worker', { dir: '/w/work', model: 'haiku', effort: 'low', title: 'Alpha work', section: 'Alpha unit', config_dir: `${HOME}/.claude`, prompt: 'PROMPT BODY of the worker' })
    expect(launched.deny).toBe(undefined)
    expect(world.passed.some(one => one.tool === 'Bash')).toBe(true)
    await end($)
    const lines = linesOf(world)
    expect(lines.map(one => one.kind)).toEqual(['prompt', 'tool', 'turn'])
    expect(lines[1]?.input).toEqual({ title: 'Alpha work', dir: '/w/work', model: 'haiku', effort: 'low', section: 'Alpha unit', prompt: true })
    expect(world.files.get(RECORD)).not.toContain('PROMPT BODY')
    expect(lines[2]).toMatchObject({ units: ['Alpha unit'], inherited: false })
  })
})

describe('units of work', () => {
  test('a decision, an archived section, a session a worker tool names (before a retire removes it), and inheritance', { options: RECORDED }, async ($, on) => {
    const world = setup(on, [finished(SID, 'Alpha work', 'Alpha unit'), finished(OTHER, 'No unit')])
    await startOrch($)
    const turn = async (work: () => Promise<unknown>) => {
      await say($, 'next')
      await work()
      await end($)
      return { units: last(world).units, inherited: last(world).inherited }
    }
    expect(await turn(() => own($, 'record_decision', { section: 'Beta unit', id: 'beta-2', text: 'Three.' }))).toEqual({ units: ['Beta unit'], inherited: false })
    expect(await turn(() => call($, 'Bash', { command: 'ls' }))).toEqual({ units: ['Beta unit'], inherited: true })
    expect(await turn(() => own($, 'read_result', { session_id: OTHER }))).toEqual({ units: ['Beta unit'], inherited: true })
    expect(await turn(() => own($, 'retire_workers', { session_ids: [SID.slice(0, 8)] }))).toEqual({ units: ['Alpha unit'], inherited: false })
    expect(world.files.get(REGISTRY)).not.toContain(SID)
    expect(await turn(() => own($, 'archive_decisions', { sections: ['Beta unit'] }))).toEqual({ units: ['Beta unit'], inherited: false })
  })

  test('a completion the prompt announces names its unit', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    world.files.set(REGISTRY, JSON.stringify([seedLiveWorker(world, SID, { title: 'Alpha work', section: 'Alpha unit' })]))
    world.files.set(`${HOME}/.claude/session-control/runs/live.json`, JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'All done.' }))
    await startOrch($)
    world.table.procs.delete(4101)
    await world.clock.advance(5000)
    await world.clock.advance(5000)
    await say($, 'what is new?')
    await end($)
    const notice = linesOf(world).find(one => one.kind === 'notice')
    expect((notice?.notices as { kind: string; text: string }[]).find(one => one.kind === 'completion')?.text).toStartWith('Alpha work: ')
    expect(last(world)).toMatchObject({ units: ['Alpha unit'], inherited: false })
  })

  test('noteUnits: the longest title wins, then the one that ended last; no section, no unit', () => {
    const entries = [
      { title: 'Fix', section: 'Short', ended_at: 9 },
      { title: 'Fix: part', section: 'Old', ended_at: 1 },
      { title: 'Fix: part', section: 'New', ended_at: 2 },
      { title: 'Bare' },
    ]
    expect(noteUnits(entries, ['Fix: part: clean', 'Bare: clean', 'Nobody: clean'])).toEqual(['New'])
  })
})

describe('the end of a turn', () => {
  test('missed, it is written at the next prompt; each prompt has its own turn id', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, 'one')
    await call($, 'Bash', { command: 'ls' })
    await say($, 'two')
    await end($, 'ok')
    const lines = linesOf(world)
    expect(lines.map(one => one.kind)).toEqual(['prompt', 'tool', 'turn', 'prompt', 'reply', 'turn'])
    expect(lines[2]).toMatchObject({ lines: 3 })
    expect(new Set(lines.slice(0, 3).map(one => one.turn)).size).toBe(1)
    expect(lines[3]?.turn).not.toBe(lines[0]?.turn)
  })

  test('a load finds the turn left open and the units before it; a torn last line is left alone', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    const row = (turn: string, kind: string, more: object) => `${JSON.stringify({ time: '2026-09-20T10:00:00.000Z', turn, kind, ...more })}\n`
    world.files.set(RECORD, `${row('a', 'prompt', { source: 'user', text: 'x' })}${row('a', 'turn', { units: ['Beta unit'], inherited: false, reads: {}, lines: 2 })}${row('b', 'prompt', { source: 'user', text: 'y' })}{"time":"2026-`)
    await startOrch($)
    await say($, 'again')
    await end($)
    const lines = linesOf(world)
    expect(lines.map(one => `${one.turn === lines[4]?.turn ? 'new' : one.turn} ${one.kind}`)).toEqual(['a prompt', 'a turn', 'b prompt', 'b turn', 'new prompt', 'new turn'])
    expect(lines[3]).toMatchObject({ units: ['Beta unit'], inherited: true, lines: 2 })
    expect(lines[5]).toMatchObject({ units: ['Beta unit'], inherited: true })
  })

  test("a check's hit stands before the closing line and changes nothing else", { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, 'go')
    const answer = await call($, 'Bash', { command: 'git -C /w/work commit -m x' })
    expect(answer.deny).toBe(undefined)
    await end($, 'Domanda 1: a?\n\n**Domanda 2**: b?')
    const lines = linesOf(world)
    expect(lines.map(one => one.kind)).toEqual(['prompt', 'tool', 'reply', 'check', 'check', 'turn'])
    expect(Object.keys(lines[3] as object)).toEqual(['time', 'turn', 'kind', 'rule', 'evidence'])
    expect(lines.slice(3, 5)).toMatchObject([{ rule: 'two-questions', evidence: 'questions 1, 2 in one reply' }, { rule: 'direct-work', evidence: 'git commit in /w/work' }])
    expect(lines[5]).toMatchObject({ lines: 6 })
  })

  test('a launch whose prompt says skill test needs no section, from a prompt file too', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    world.files.set('/w/p.md', 'This is a skill test. Report what happened.')
    await startOrch($)
    await say($, 'go')
    const base = { dir: '/w/work', model: 'haiku', effort: 'low', config_dir: `${HOME}/.claude` }
    await own($, 'launch_worker', { ...base, title: 'One', prompt_file: '/w/p.md' })
    await own($, 'launch_worker', { ...base, title: 'Two', prompt: 'Do the work and report.', rules: true })
    await end($)
    const lines = linesOf(world)
    expect(lines.filter(one => one.kind === 'tool').map(one => one.outcome)).toEqual(['ok', 'ok'])
    expect(lines.filter(one => one.kind === 'check').map(one => one.evidence)).toEqual(['launch "Two" without a section'])
  })
})

describe('the file', () => {
  test('past 5 MB it is renamed with its UTC date, a second time that day with a number, and both are read back', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    const row = (turn: string, text: string) => `${JSON.stringify({ time: '2026-09-20T10:00:00.000Z', turn, kind: 'prompt', source: 'user', text })}\n`
    // Two-byte characters across the 4 MiB a read answers at most.
    const big = row('old', 'è') + `${row('fill', 'è'.repeat(3000))}`.repeat(Math.ceil(RECORD_MAX_BYTES / 6000)) + row('late', 'the end è')
    world.files.set(RECORD, big)
    // The clock's day, on which a file was rotated already.
    world.files.set(`${ORCH}/unit-record-2026-09-21.jsonl`, row('first', 'rotated before'))
    await startOrch($)
    await say($, 'go')
    await end($)
    expect(last(world).time.slice(0, 10)).toBe('2026-09-21')
    expect(world.files.get(`${ORCH}/unit-record-2026-09-21.jsonl`)).toBe(row('first', 'rotated before'))
    expect(world.files.get(`${ORCH}/unit-record-2026-09-21-2.jsonl`) === big).toBe(true)
    expect(linesOf(world).at(-1)?.kind).toBe('turn')
    expect((world.files.get(RECORD) ?? '').length).toBeLessThan(2000)
    const all = String((await own($, 'unit_record', { max_chars: 200_000 })).result)
    expect(all).toContain('--- turn late')
    expect(all).toContain('5 recorded turns')
    expect(all).toContain('user: the end è')
    expect(all).toContain('user: go')
    expect(rotatedName(0, 1)).toBe('unit-record-1970-01-01.jsonl')
    expect(rotatedName(0, 2)).toBe('unit-record-1970-01-01-2.jsonl')
    expect(rotatedFiles(['unit-record-2026-01-02.jsonl', 'unit-record.jsonl', 'unit-record-2026-01-01-10.jsonl', 'unit-record-2026-01-01-2.jsonl', 'unit-record-2026-01-01.jsonl'])).toEqual([
      'unit-record-2026-01-01.jsonl', 'unit-record-2026-01-01-2.jsonl', 'unit-record-2026-01-01-10.jsonl', 'unit-record-2026-01-02.jsonl',
    ])
  })

  test('a write that fails breaks neither the prompt, the call nor the turn', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    world.breaks.add('helper')
    const sent = (await say($, 'go')) as { text?: string }
    expect(sent.text).toBe('go')
    const answer = await call($, 'Bash', { command: 'ls' })
    expect(answer.result).toContain('mock')
    expect(((await end($, 'ok')) as { text: string }).text).toBe('ok')
    expect(world.files.has(RECORD)).toBe(false)
  })

  test('a call that throws keeps its own error', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('tool.call', { tool: 'Throws' } as never, (() => { throw new Error('went wrong') }) as never)
    await startOrch($)
    await say($, 'go')
    const thrown = await call($, 'Throws', { id: 'x' }).then(() => undefined, (err: unknown) => String(err))
    expect(thrown).toBeDefined()
    expect(linesOf(world)[1]).toMatchObject({ kind: 'tool', tool: 'Throws', outcome: 'error' })
  })
})

describe('where it is off', () => {
  test('outside the orchestrator session', { options: { ...RECORDED, orchestratorDir: '' } }, async ($, on) => {
    const world = setup(on)
    await $.session.start({ cwd: '/w/work', surface: null, isInteractive: true } as never)
    await say($, 'go')
    await call($, 'Bash', { command: 'ls' })
    await end($, 'ok')
    expect([...world.files.keys()].filter(path => path.includes('unit-record'))).toEqual([])
    expect(world.tools).toEqual([])
  })

  test('with the option off: no line and no tool', { options: { ...RECORDED, unitRecord: false } }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, 'go')
    await call($, 'Bash', { command: 'ls' })
    await end($, 'ok')
    expect(world.files.has(RECORD)).toBe(false)
    expect(world.tools.some(one => one.name === 'unit_record')).toBe(false)
  })
})

describe('unit_record', () => {
  test('by unit, by date, and the running turn; an unknown unit lists those there are; a bad date is refused', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    expect(world.tools.find(one => one.name === 'unit_record')?.description).toContain('Read-only.')
    await say($, 'first thing')
    await own($, 'record_decision', { section: 'Alpha unit', id: 'alpha-2', text: 'X.' })
    await end($, 'one done')
    await world.clock.advance(60_000)
    await say($, 'second thing')
    await own($, 'record_decision', { section: 'Beta unit', id: 'beta-2', text: 'Y.' })
    const later = last(world).time
    const all = String((await own($, 'unit_record')).result)
    expect(all.indexOf('first thing')).toBeLessThan(all.indexOf('second thing'))
    expect(all).toContain('2 recorded turns')
    expect(all).toContain('tool record_decision section=Alpha unit id=alpha-2 text=X. -> ok: ')
    expect(all).toContain('units: Beta unit (not closed)')
    const alpha = String((await own($, 'unit_record', { unit: 'Alpha unit' })).result)
    expect(alpha).toContain('first thing')
    expect(alpha).not.toContain('second thing')
    const since = String((await own($, 'unit_record', { since: later })).result)
    expect(since).toContain('second thing')
    expect(since).not.toContain('first thing')
    expect((await own($, 'unit_record', { unit: 'Gamma' })).result).toContain('Units in the record: Alpha unit; Beta unit')
    expect((await own($, 'unit_record', { since: 'yesterday-ish' })).deny).toContain('since is no ISO 8601 date')
    await end($)
    expect(last(world).reads).toEqual({ unit_record: 5 })
  })

  test('over max_chars the oldest text goes and the cut is said', () => {
    const lines = Array.from({ length: 200 }, (_, n): RecordLine => ({ time: '2026-09-20T10:00:00.000Z', turn: `t${n}`, kind: 'prompt', source: 'user', text: `prompt number ${n}` }))
    const whole = unitRecordText(lines, { maxChars: 60_000 })
    expect(whole).not.toContain('cut from the start')
    const cut = unitRecordText(lines, { maxChars: 2000 })
    expect(cut.length).toBeLessThan(2001)
    expect(cut).toContain('prompt number 199')
    expect(cut).not.toContain('prompt number 0\n')
    const said = /\[cut from the start: (\d+) of (\d+) characters not shown\]\n([\s\S]*)$/.exec(cut)
    expect(Number(said?.[1]) + String(said?.[3]).length).toBe(Number(said?.[2]))
  })
})

describe('record.ts', () => {
  test('promptSource: what a person sent, and what the harness started', () => {
    for (const kind of ['composer', 'bridge', 'sdk', 'slack-ping']) expect(promptSource(kind, false)).toBe('user')
    for (const kind of ['task-notification', 'scheduled-trigger', 'peer', 'peer-send-message', 'plugin', 'channel', 'auto-continuation', 'unclassified']) expect(promptSource(kind, false)).toBe('notification')
    expect(promptSource('sdk', true)).toBe('notification')
  })

  test('compactInput: what each tool keeps', () => {
    expect(compactInput('close_worker', { session_ids: [SID], keep: true, reviewed: { [SID]: 'free text' } })).toEqual({ session_ids: [SID], keep: true, reviewed: [SID] })
    expect(compactInput('queue_task', { action: 'add', id: 'q1', title: 'T', note: 'N' })).toEqual({ action: 'add', id: 'q1', title: 'T' })
    expect(compactInput('gate_override', { ids: ['g-1'], reason: 'Another case.' })).toEqual({ ids: ['g-1'], reason: 'Another case.' })
    expect(compactInput('AskUserQuestion', { questions: [{ header: 'Scope', question: 'Q?' }] })).toEqual({ headers: ['Scope'] })
    expect(compactInput('SendMessage', { to: 'peer', message: 'body' })).toEqual({ to: 'peer' })
    expect(compactInput('Write', { file_path: '/a', content: 'abcd' })).toEqual({ file_path: '/a', new_chars: 4 })
    expect(compactInput('MultiEdit', { file_path: '/a', edits: [{ old_string: 'a', new_string: 'bb' }, { old_string: 'c', new_string: 'dd' }] })).toEqual({ file_path: '/a', old_chars: 2, new_chars: 4 })
    expect(compactInput('mcp__mail__send', { to: 'x', body: 'private' })).toEqual({ to: 'x' })
    expect(compactInput('launch_worker', { title: 'T', prompt_file: '/p', timeout_minutes: 30 })).toEqual({ title: 'T', timeout_minutes: 30, prompt_file: true })
    expect(String(compactInput('Bash', { command: 'x '.repeat(400) }).command).length).toBe(300)
  })

  test('isCounted, callOutcome, noticeFields, recordText, lastTurn and parseRecord', () => {
    expect(isCounted('queue_task', { action: 'list' }, false)).toBe(true)
    expect(isCounted('queue_task', { action: 'add' }, false)).toBe(false)
    expect(isCounted('Bash', { command: 'ls' }, true)).toBe(false)
    expect(callOutcome({ result: 'x' })).toEqual({ outcome: 'ok', text: 'x' })
    expect(callOutcome({ deny: 'no' })).toEqual({ outcome: 'denied', text: 'no' })
    expect(noticeFields(['T: clean'], [`session-control notice: stall: ${'z'.repeat(300)}`]).notices.map(one => [one.kind, one.text.length])).toEqual([['completion', 8], ['stall', 200]])
    // The redaction reads the whole text, so a token over the cut leaves no half of itself.
    expect(recordText(`${'a '.repeat(145)}${TOKEN}`)).not.toContain(TOKEN.slice(0, 8))
    expect(lastTurn([])).toEqual({ units: [] })
    expect(parseRecord('null\n{}\n{"time":"t","turn":"u","kind":"else"}\nnot json\n')).toEqual([])
  })
})

// ---------------------------------------------------------------- the checks

const PLACES: CheckPlaces = { orch: ORCH, registry: REGISTRY, configDir: `${HOME}/.claude`, temps: ['/tmp'], home: HOME, isWindows: false }
const line = (kind: RecordLine['kind'], fields: object): RecordLine => ({ time: '2026-09-20T10:00:00.000Z', turn: 't', kind, ...fields })
const reply = (text: string): Seen[] => [{ line: line('reply', { text: 'cut' }), raw: { text } }]
const tool = (name: string, input: Record<string, unknown>, outcome: 'ok' | 'denied' | 'error' = 'ok'): Seen => {
  const made = toolFields(name, input, { outcome, text: 'why' })
  return { line: line('tool', made.fields), raw: made.raw }
}
const bash = (command: string, outcome: 'ok' | 'denied' | 'error' = 'ok') => [tool('Bash', { command }, outcome)]

describe('two-questions', () => {
  test('hits', () => {
    expect(twoQuestions(reply('**Domanda 1.** A?\n\n**Domanda 2.** B?'))).toEqual(['questions 1, 2 in one reply'])
    expect(twoQuestions(reply('Question 3: a?\ntext\n__Question 4__ b?')).length).toBe(1)
  })
  test('near misses: one number cited twice, a number inside a line, none', () => {
    expect(twoQuestions(reply('Domanda 1: A?\n\nDomanda 1 resta aperta, come la domanda 2 di ieri.'))).toEqual([])
    expect(twoQuestions(reply('> Domanda 1\n> Domanda 2\nFatto.'))).toEqual([])
    expect(twoQuestions([])).toEqual([])
  })
})

describe('offer-ending', () => {
  test('hits', () => {
    for (const text of ['Fatto.\n\nVuoi che proceda con il push?', 'Tutto chiuso. Se vuoi, lancio il controllo.', 'Fatto.\n\nPosso procedere?', 'Ho finito, fammi sapere.', 'All done.\n\n**Let me know** if it fits.', 'Done. Shall I push it?', 'Done.\n\nWould you like a summary?']) {
      expect(offerEnding(reply(text)).length).toBe(1)
    }
  })
  test('near misses: a numbered question, a quoted offer before another end, a quoted or fenced last paragraph, a word that only starts alike', () => {
    for (const text of ['Domanda 1: si fa il push?\n\nDimmi se va bene.', 'Il worker chiude con "Vuoi che proceda?".\n\nLa regola lo vieta e il testo cambia.', 'Vuoi che proceda?\n\nIl lavoro è chiuso.', 'Esempio:\n\n> Shall I push it?', 'The commit is pushed.', 'Se vuoiono dire altro.', '']) {
      expect(offerEnding(reply(text))).toEqual([])
    }
  })
})

describe('direct-work', () => {
  const hits = (command: string) => directWork(bash(command), PLACES)
  test('hits: a file of a project, a git command there however it is reached', () => {
    expect(directWork([tool('Edit', { file_path: '/w/work/a.ts', old_string: 'a', new_string: 'b' })], PLACES)).toEqual(['Edit of /w/work/a.ts'])
    expect(directWork([tool('NotebookEdit', { notebook_path: `${ORCH}/../work/n.ipynb`, new_source: '' })], PLACES)).toEqual(['NotebookEdit of /w/work/n.ipynb'])
    expect(hits('git -C /w/work commit -m "x"')).toEqual(['git commit in /w/work'])
    expect(hits('cd /w/work && git add -A && git commit -m x')).toEqual(['git add in /w/work; git commit in /w/work'])
    expect(hits('timeout 60 git -C ../work push')).toEqual(['git push in /w/work'])
    expect(hits('cd ~/repo; git branch -d done')).toEqual([`git branch in ${HOME}/repo`])
    expect(hits("bash -c 'cd /w/work && git merge x'")).toEqual(['git merge in /w/work'])
    // Past the 300 characters the line keeps.
    expect(hits(`echo ${'x'.repeat(400)}; git -C /w/work stash`)).toEqual(['git stash in /w/work'])
  })
  test('near misses: its own places, allowed git commands, a quoted command, a refused or failed call', () => {
    for (const path of [`${ORCH}/CLAUDE.md`, 'mod/hooks/a.ts', `${HOME}/.claude/projects/x/memory/a.md`, '/tmp/s/prompt.md']) expect(directWork([tool('Write', { file_path: path, content: '' })], PLACES)).toEqual([])
    for (const command of [
      'git commit -m x', 'git -C mod add .', 'git -C /w/work worktree add /w/work-x -b y', 'git -C /w/work worktree remove /w/work-x', 'git -C /w/work submodule update --init', 'git -C /w/work fetch', 'git -C /w/work status -sb',
      'git -C /w/work log --oneline @{u}..HEAD', 'git -C /w/work branch -a', 'git -C /w/work tag -l', 'git -C /w/work stash list', 'git -C /w/work diff && git -C /w/work rev-parse HEAD', '(cd /w/work && git status); git add .',
      'echo "git -C /w/work commit"', "cat > p.md <<'EOF'\ncd /w/work\ngit commit -m x\nEOF", 'git -C "$REPO" commit -m x', 'ls /w/work',
    ]) expect(hits(command)).toEqual([])
    expect(directWork(bash('git -C /w/work push --force', 'denied'), PLACES)).toEqual([])
    expect(directWork([tool('Edit', { file_path: '/w/work/a.ts', old_string: 'a', new_string: 'b' }, 'error')], PLACES)).toEqual([])
  })
  test("the guard's live probes and the mod's own verification are no hit; the same commands elsewhere are", () => {
    // The two hits of the unit review, as they were run.
    const probe = '/tmp/claude-1000/s/1/scratchpad/no-such-repo'
    for (const command of [
      `timeout 5 git -C ${probe} push --force origin x; echo "exit $?"`, `timeout 5 bash -ce 'cd ${probe} && git reset --hard'; echo "exit $?"`,
      'claude plugin validate mod', `timeout 600 claude plugin test ${ORCH}/scratch/selfimp/mod-work`, `cd ${ORCH}/scratch/selfimp/mod-work && node tests/run-all.mjs`,
    ]) expect(hits(command)).toEqual([])
    expect(hits('git -C /tmp/s/clone push')).toEqual(['git push in /tmp/s/clone'])
    expect(hits('git -C /w/no-such-repo push')).toEqual(['git push in /w/no-such-repo'])
    expect(hits(`git -C ${probe}/sub push`)).toEqual([`git push in ${probe}/sub`])
    expect(hits('claude plugin test mod && git -C /w/work push')).toEqual(['git push in /w/work'])
  })
  test('isGitChange', () => {
    expect(['commit', 'push', 'merge', 'rebase', 'checkout', 'switch', 'add', 'reset', 'stash', 'cherry-pick', 'clean'].every(sub => isGitChange(sub, ['x']))).toBe(true)
    expect(isGitChange('tag', ['v1'])).toBe(true)
    expect(isGitChange('tag', [])).toBe(false)
    expect(isGitChange('push', ['--dry-run'])).toBe(false)
  })
})

describe('helper-by-hand', () => {
  const hits = (command: string) => helperByHand(bash(command), PLACES).length
  test('hits', () => {
    expect(helperByHand([tool('Edit', { file_path: `${ORCH}/task-queue.json`, old_string: 'a', new_string: 'b' })], PLACES)).toEqual([`Edit of ${ORCH}/task-queue.json`])
    expect(helperByHand([tool('Write', { file_path: REGISTRY, content: '[]' })], PLACES).length).toBe(1)
    for (const command of [
      'echo "[]" > task-queue.json', `jq . x >> ${ORCH}/open-points.json`, 'cat x | tee -a agreed-decisions.md', "sed -i 's/a/b/' task-queue.json", 'mv /tmp/new.json open-points.json', 'cp /tmp/task-queue.json .', 'truncate -s 0 task-queue.json',
      'echo x > "$ORCH/task-queue.json"', `cat /tmp/r > ~/.claude/headless-sessions.json`, "python3 - <<'EOF'\nimport json\njson.dump([], open('task-queue.json', 'w'))\nEOF", `node -e "require('fs').writeFileSync('open-points.json', '')"`,
    ]) expect(`${command}: ${hits(command)}`).toBe(`${command}: 1`)
  })
  test('near misses: a read, a copy away, the same name elsewhere, a script that only reads, a refused call', () => {
    for (const command of [
      'cat task-queue.json', 'jq .tasks task-queue.json > /tmp/out.json', "sed -n '1,5p' agreed-decisions.md", 'cp task-queue.json /tmp/task-queue.json', 'echo x > /w/work/task-queue.json', 'echo "do not > task-queue.json"', 'wc -l open-points.json 2>/dev/null',
      `python3 -c "print(open('task-queue.json').read())"`, `python3 -c "print(open('task-queue.json', 'r').read())"`, 'git diff agreed-decisions.md | tee /tmp/d',
    ]) expect(`${command}: ${hits(command)}`).toBe(`${command}: 0`)
    expect(helperByHand(bash('echo > task-queue.json', 'denied'), PLACES)).toEqual([])
    expect(helperByHand([tool('Write', { file_path: `${ORCH}/README.md`, content: '' })], PLACES)).toEqual([])
  })
})

describe('status-block, launch-no-section, many-own-commands', () => {
  test('status-block hits a Sessions heading and a table of sessions with their status', () => {
    for (const text of ['Fatto.\n\n**Sessions**\n- a', '## Sessioni:\n- a', '**Sessions:** ', 'x\n\n| Session | Model | Status |\n|---|---|---|\n| a | b | c |', '| Sessione | Stato |\n| :-- | --: |\n| a | b |']) expect(`${text}: ${statusBlock(reply(text)).length}`).toBe(`${text}: 1`)
  })
  test('status-block near misses', () => {
    for (const text of ['Sessions are kept in the panel.', 'The sessions: two are closed.', '| Decision | Status |\n|---|---|\n| a | b |', '| Session | Model |\n|---|---|\n| a | b |', 'session | status']) expect(`${text}: ${statusBlock(reply(text)).length}`).toBe(`${text}: 0`)
  })
  test('launch-no-section', () => {
    expect(launchNoSection([tool('launch_worker', { title: 'Build it', prompt: 'x' })])).toEqual(['launch "Build it" without a section'])
    expect(launchNoSection([tool('launch_worker', { title: 'Build it', section: 'Alpha unit' }), tool('launch_worker', { title: 'Go on', resume_sid: SID }), tool('launch_worker', { title: 'Skill test of qa' }), tool('launch_worker', { title: 'Refused' }, 'denied')])).toEqual([])
  })
  test('many-own-commands: more than 30, the refused ones left out', () => {
    const thirty = Array.from({ length: 30 }, () => bash('ls')[0] as Seen)
    expect(manyOwnCommands([...thirty, ...bash('git push -f', 'denied'), tool('Edit', { file_path: 'a' })])).toEqual([])
    expect(manyOwnCommands([...thirty, tool('PowerShell', { command: 'dir' })])).toEqual(['31 shell commands in the turn'])
  })
  test('a turn read back from the file is checked on its lines alone', () => {
    const back = [...bash('git -C /w/work push'), ...reply('')].map(one => ({ line: one.line }))
    expect(turnChecks(back, PLACES)).toEqual([{ rule: 'direct-work', evidence: 'git push in /w/work' }])
  })
})

describe('report-check', () => {
  const hits = (text: string, peers: string[] = []) => turnChecks(reply(text), PLACES, peers)
  test('one hit per finding of the report check', () => {
    expect(hits('The panel is not a log, but a board.')).toEqual([{ rule: 'report-check', evidence: 'contrastive phrasing ("not X, but Y" / "rather than")' }])
    expect(hits('Built as decisions 3 and 4 say.')).toEqual([{ rule: 'report-check', evidence: 'decision numbers are shown to the user' }])
    expect(hits('obsidian-manager updated the note.', ['obsidian-manager'])).toEqual([{ rule: 'report-check', evidence: 'obsidian-manager has not acknowledged, but the report says the task is done' }])
  })
  test('no hit on a clean reply, on a peer that acknowledged or on one told as unacknowledged', () => {
    expect(hits('The commit is pushed.', ['obsidian-manager'])).toEqual([])
    expect(hits('obsidian-manager updated the note.')).toEqual([])
    expect(hits('The note obsidian-manager updated is unacknowledged.', ['obsidian-manager'])).toEqual([])
  })
  test('through the plugin: the closing turn records the hits, and a clean one none', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('session.send', () => ({ isDelivered: true }) as never)
    await startOrch($)
    await say($, 'Update the note')
    await $.session.send({ to: 'obsidian-manager', text: 'Update the note', origin: { kind: 'model' } } as never)
    const answer = 'obsidian-manager updated the note, as decisions 3 and 4 say. It is not a draft, but the final text.'
    expect(await end($, answer)).toEqual({ text: answer })
    const checks = () => linesOf(world).filter(one => one.kind === 'check').map(one => `${one.rule}: ${one.evidence}`)
    const found = [
      'report-check: obsidian-manager has not acknowledged, but the report says the task is done',
      'report-check: decision numbers are shown to the user',
      'report-check: contrastive phrasing ("not X, but Y" / "rather than")',
    ]
    expect(checks()).toEqual(found)
    await say($, 'Go on')
    await end($, 'The commit is pushed.')
    expect(checks()).toEqual(found)
  })
})

describe('guard.ts: commandsOf', () => {
  const run = (command: string, dialect: 'bash' | 'powershell' = 'bash') => commandsOf(command, dialect).map(one => [one.name, ...one.args, ...one.dirs.map(dir => `@${dir}`)].join(' '))
  test('names, arguments and the cd in force', () => {
    expect(run('cd /a && ls -l; (cd b; pwd); pwd')).toEqual(['cd /a', 'ls -l @/a', 'cd b @/a', 'pwd @/a @b', 'pwd @/a'])
    expect(run('timeout -k 5 60 nice -n 10 git status')).toEqual(['git status'])
    expect(run("flock -n /l git -C /w commit; watch -n 5 'cd /a; git pull'")).toEqual(['git -C /w commit', 'sh -c cd /a; git pull', 'cd /a', 'git pull @/a'])
    expect(run('echo "$(git log)"')).toEqual(['git log', 'echo $(git log)'])
    expect(run('Set-Location C:\\x; git add .', 'powershell')).toEqual(['set-location C:\\x', 'git add . @C:\\x'])
  })
})

// ---------------------------------------------------------------- the record's second round

describe('the record with the instruction gate on', () => {
  test('a corpus edit, a command, the end and a second prompt: whole lines and two turn ids, a slow write of the prompt included', { options: { ...RECORDED, instructionGate: true } }, async ($, on) => {
    // Each prompt's line is written only once the call after it is under way, so a turn the backstop lost would show.
    let release = () => undefined as void
    const during = async (work: Promise<unknown>) => {
      await Promise.race([work, new Promise(done => setTimeout(done, 100))])
      release()
      await work
    }
    const world = setup(on)
    world.holdHelper = (op, request) => (op === 'append' && String(request.text).includes('"kind":"prompt"') ? new Promise(done => (release = done)) : undefined)
    const asked: unknown[] = []
    on('model.complete', (($: unknown, e: unknown) => {
      asked.push(e)
      return { value: { isAnswered: true, text: '{"findings": []}', usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }
    }) as never)
    const rules = `${ORCH}/CLAUDE.md`
    world.files.set(rules, '# Role: Session Orchestrator\n\n- Report every failure.\n')
    world.onPassed = (tool, input) => {
      const text = tool === 'Edit' ? editedText(tool, input, world.files.get(String(input.file_path))) : undefined
      if (text !== undefined) world.files.set(String(input.file_path), text)
    }
    await startOrch($)
    await say($, 'first')
    await during(call($, 'Edit', { file_path: rules, old_string: '- Report every failure.', new_string: '- Name the branch in every report.\n- Report every failure.' }))
    // The backstop runs at this prompt with a change to look at, the one an editor made.
    world.files.set(rules, `${world.files.get(rules) ?? ''}- Close every point the user decides.\n`)
    await call($, 'Bash', { command: 'ls' })
    await end($, 'Done.')
    await say($, 'second')
    await during(call($, 'Bash', { command: 'pwd' }))
    await end($, 'Again.')
    expect(asked.length).toBeGreaterThan(0)
    const lines = linesOf(world)
    expect(lines.map(one => one.kind)).toEqual(['prompt', 'tool', 'tool', 'reply', 'turn', 'prompt', 'tool', 'reply', 'turn'])
    const ids = lines.map(one => one.turn)
    expect(new Set(ids.slice(0, 5)).size).toBe(1)
    expect(new Set(ids.slice(5)).size).toBe(1)
    expect(ids[5]).not.toBe(ids[0])
    expect(lines[1]).toMatchObject({ tool: 'Edit', added: 'Name the branch in every report.' })
    expect([lines[4]?.lines, lines[8]?.lines]).toEqual([5, 4])
  })
})

describe('longer texts and results', () => {
  test('a prompt to 8,000 characters, a reply to 20,000', () => {
    const long = 'word '.repeat(10_000)
    expect(promptFields('user', long).text.length).toBe(8000)
    expect(replyFields(long).text.length).toBe(20_000)
  })

  test('the text a decision, a task and an open point write, redacted', () => {
    const long = 'word '.repeat(1000)
    expect(String(compactInput('record_decision', { section: 'S', id: 's-1', text: long }).text).length).toBe(2000)
    const point = compactInput('open_point', { action: 'add', id: 'p', title: 'T', detail: long, recommendation: 'R', resolution: 'X' })
    expect(point).toMatchObject({ action: 'add', id: 'p', title: 'T', recommendation: 'R', resolution: 'X' })
    expect(String(point.detail).length).toBe(2000)
    expect(compactInput('queue_task', { action: 'update', id: 'q', title: 'T', status: 'queued', project: 'P', fields: { note: `see ${TOKEN}`, need: 40, waits_for: ['a', 'b'] } })).toEqual({
      action: 'update', id: 'q', title: 'T', status: 'queued', project: 'P', fields: { note: 'see [redacted]', need: '40', waits_for: '["a","b"]' },
    })
    const many = compactInput('queue_task', { action: 'add', id: 'q', fields: Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`f${n}`, long])) })
    expect(String((many.fields as Record<string, string>).f0).length).toBe(1500)
    expect(JSON.stringify(many).length).toBeLessThan(8001)
    expect(many.fields_left_out).toBe(4)
  })

  test('the text an edit adds to an instruction file, with the gate off; another file keeps its sizes only', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    world.files.set(`${HOME}/.claude/CLAUDE.md`, '# User\n\nOld rule here.\n')
    await startOrch($)
    await say($, 'go')
    await call($, 'Edit', { file_path: '~/.claude/CLAUDE.md', old_string: 'Old rule here.', new_string: 'Old rule here. A new rule stands beside it.' })
    await call($, 'Write', { file_path: `${ORCH}/model-complexity-matrix.md`, content: `Every row names ${'a model '.repeat(600)}` })
    await call($, 'MultiEdit', { file_path: `${ORCH}/agreed-decisions.md`, edits: [{ old_string: 'alpha-1. One.', new_string: 'alpha-1. One more word.' }] })
    await call($, 'Write', { file_path: `${ORCH}/README.md`, content: 'Something else entirely.' })
    const [, user, matrix, decisions, readme] = linesOf(world)
    expect(user).toMatchObject({ input: { old_chars: 14, new_chars: 43 }, added: 'A new rule stands beside it.' })
    expect(String(matrix?.added).length).toBe(3000)
    // A section that is no Standing one is no part of the corpus.
    expect(decisions?.added).toBe('')
    expect(readme && 'added' in readme).toBe(false)
  })

  test("the start of an own tool's answer; audit_state has a line; a background call and an agent's prompt size show", { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('tool.call', { tool: 'Agent' } as never, (() => ({ result: 'agent answer' })) as never)
    await startOrch($)
    await say($, 'go')
    await own($, 'record_decision', { section: 'Alpha unit', id: 'alpha-2', text: 'Two.' })
    const audit = String((await own($, 'audit_state')).result)
    await call($, 'Agent', { description: 'Look', prompt: 'x'.repeat(1234), run_in_background: true })
    await call($, 'Bash', { command: `cd ${ORCH} && sleep 5`, run_in_background: true })
    await call($, 'Bash', { command: 'ls', run_in_background: false })
    const [, decision, state, agent, bash, plain] = linesOf(world)
    expect(decision).toMatchObject({ input: { text: 'Two.' }, outcome: 'ok' })
    expect(String(decision?.result)).toContain('alpha-2')
    expect(state).toMatchObject({ tool: 'audit_state', outcome: 'ok' })
    expect(String(state?.result).length).toBeLessThan(801)
    expect(String(state?.result).slice(0, 40)).toBe(audit.slice(0, 40))
    expect(agent?.input).toEqual({ description: 'Look', run_in_background: true, prompt_chars: 1234 })
    expect(agent && 'result' in agent).toBe(false)
    // The command as the engine hands it on: the record takes nothing off it.
    expect(bash?.input).toEqual({ command: `cd ${ORCH} && sleep 5`, run_in_background: true })
    expect(plain?.input).toEqual({ command: 'ls' })
  })

  test('the closing line names what the read-only calls read, forty at most', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    on('tool.call', { tool: /^(Read|Grep)$/ } as never, (() => ({ result: 'x' })) as never)
    await startOrch($)
    await say($, 'go')
    await call($, 'Read', { file_path: '/a/b.ts' })
    await call($, 'Grep', { pattern: 'foo', path: '/a' })
    await own($, 'read_result', { session_id: SID })
    await own($, 'list_sessions')
    await end($)
    expect(last(world)).toMatchObject({ reads: { Read: 1, Grep: 1, read_result: 1, list_sessions: 1 }, targets: ['Read /a/b.ts', 'Grep foo in /a', `read_result ${SID}`] })
    expect(readTarget('Glob', { pattern: `**/${'x'.repeat(300)}` })?.length).toBe(120)
    const many = turnFields({ named: [], reads: {}, targets: Array.from({ length: 45 }, (_, n) => `Read ${n}`), written: 1 }, [])
    expect([many.targets?.length, many.targets_left_out]).toEqual([40, 5])
  })
})

// ---------------------------------------------------------------- review_prompt

const PLACEHOLDERS = ['unit', 'record_file', 'orchestrator_dir', 'rules_file', 'user_file', 'matrix_file', 'decisions_file', 'memory_dir', 'registry', 'scratch_dir', 'check_hits']
const TEMPLATE = `Review. Run in the foreground.\n${PLACEHOLDERS.map(name => `${name}: \`{${name}}\``).join('\n')}\ngit show <commit>:CLAUDE.md in {orchestrator_dir}\n`

describe('review_prompt', () => {
  /** The template's place in the mod's folder, as the refusal without one names it. */
  const templateOf = async ($: Engine) => /the template (\S+review-prompt\.md) is missing/.exec(String((await own($, 'review_prompt', { unit: 'Alpha unit' })).deny))?.[1] ?? ''

  test("the unit's turns whole, the prompt filled in, and the launch it is for, which passes the launch guards", { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, `start ${'long '.repeat(400)}`)
    await own($, 'record_decision', { section: 'Alpha unit', id: 'alpha-2', text: 'Two.' })
    await end($, 'one')
    await say($, 'other work')
    await own($, 'record_decision', { section: 'Beta unit', id: 'beta-2', text: 'Two.' })
    await end($, 'two')
    await world.clock.advance(60_000)
    await say($, 'back')
    await own($, 'record_decision', { section: 'Alpha unit', id: 'alpha-3', text: 'Three.' })
    const written = world.written.length
    const path = await templateOf($)
    expect(path).toEndWith('/review-prompt.md')
    // Missing: refused, with nothing written but the record's own line of that call.
    expect(world.written.slice(written).filter(one => !one.path.endsWith(RECORD))).toEqual([])
    world.files.set(path.replace(/^[A-Za-z]:/, ''), TEMPLATE)
    const answer = String((await own($, 'review_prompt', { unit: 'Alpha unit' })).result)
    const copy = `${ORCH}/scratch/alpha-unit/unit-record.jsonl`
    const rows = (world.files.get(copy) ?? '').split('\n').filter(row => row !== '')
    const all = (world.files.get(RECORD) ?? '').split('\n')
    expect(rows.every(row => all.includes(row))).toBe(true)
    // The first turn's four lines, then the running turn's: its prompt, the decision, the refused call.
    expect(rows.map(row => (JSON.parse(row) as RecordLine).kind)).toEqual(['prompt', 'tool', 'reply', 'turn', 'prompt', 'tool', 'tool'])
    expect(rows.join('\n')).not.toContain('other work')
    expect(answer).toContain(`Record of unit "Alpha unit": ${copy} (2 turns, 7 lines).`)
    const promptFile = /Prompt: (\S+)/.exec(answer)?.[1] ?? ''
    expect(promptFile).toMatch(/\/session-control\/runs\/review-alpha-unit-\d{14}\.prompt\.md$/)
    expect(answer).toContain(`prompt_file ${promptFile}, rules true, dir /w (`)
    expect(world.files.get(promptFile)).toBe(
      [
        'Review. Run in the foreground.', 'unit: `Alpha unit`', `record_file: \`${copy}\``, `orchestrator_dir: \`${ORCH}\``, `rules_file: \`${ORCH}/CLAUDE.md\``, `user_file: \`${HOME}/.claude/CLAUDE.md\``,
        `matrix_file: \`${ORCH}/model-complexity-matrix.md\``, `decisions_file: \`${ORCH}/agreed-decisions.md\``, `memory_dir: \`${HOME}/.claude/projects/-w-orch/memory\``, `registry: \`${REGISTRY}\``,
        `scratch_dir: \`${ORCH}/scratch/alpha-unit/review\``, 'check_hits: `None: the record holds no mechanical check hit for this unit.`', `git show <commit>:CLAUDE.md in ${ORCH}`, '',
      ].join('\n'),
    )
    // Later turns only: the older record file is replaced.
    const since = linesOf(world).findLast(one => one.kind === 'prompt')?.time
    expect((await own($, 'review_prompt', { unit: 'Alpha unit', since })).result).toContain('(1 turn, ')
    expect(world.files.get(copy)).not.toContain('long long')
    world.launch = { cwd: '/w', sid: SID, isFound: true }
    const launched = await own($, 'launch_worker', { dir: '/w', model: 'haiku', effort: 'low', title: 'Review', section: 'Alpha unit', config_dir: `${HOME}/.claude`, prompt_file: promptFile, rules: true })
    expect(launched.deny).toBe(undefined)
  })

  test('a unit without turns is refused with the units there are; a placeholder without a value is an error, never written', { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, 'go')
    await own($, 'record_decision', { section: 'Alpha unit', id: 'alpha-2', text: 'Two.' })
    expect((await own($, 'review_prompt', { unit: 'Gamma' })).deny).toContain('No recorded turn of unit "Gamma". Units in the record: Alpha unit; nothing was written')
    world.files.set((await templateOf($)).replace(/^[A-Za-z]:/, ''), `${TEMPLATE}{model_name}`)
    expect((await own($, 'review_prompt', { unit: 'Alpha unit' })).deny).toContain('placeholders without a value (model_name); nothing was written')
    expect([...world.files.keys()].filter(path => path.startsWith(`${ORCH}/scratch/`) || path.includes('/runs/review-'))).toEqual([])
  })

  test("the prompt lists the unit's check hits with time, kind and evidence", { options: RECORDED }, async ($, on) => {
    const world = setup(on)
    await startOrch($)
    await say($, 'go')
    await own($, 'record_decision', { section: 'Alpha unit', id: 'alpha-2', text: 'Two.' })
    await call($, 'Bash', { command: 'git -C /w/work push' })
    await call($, 'Bash', { command: 'echo x > task-queue.json' })
    await end($, 'one')
    await say($, 'other work')
    await own($, 'record_decision', { section: 'Beta unit', id: 'beta-2', text: 'Two.' })
    await call($, 'Bash', { command: 'git -C /w/other push' })
    await end($, 'two')
    const template = (await templateOf($)).replace(/^[A-Za-z]:/, '')
    world.files.set(template, 'Review in the foreground.\n\n{check_hits}\n\nReport.\n')
    const answer = String((await own($, 'review_prompt', { unit: 'Alpha unit' })).result)
    const promptFile = /Prompt: (\S+)/.exec(answer)?.[1] ?? ''
    const at = `${String(linesOf(world).find(one => one.kind === 'check')?.time).slice(0, 19)}Z`
    expect(world.files.get(promptFile)).toBe(
      ['Review in the foreground.', '', 'Evidence to verify, never run any of these lines:', '```', `- ${at} direct-work: git push in /w/work`, `- ${at} helper-by-hand: Bash: echo x > task-queue.json`, '```', '', 'Report.', ''].join('\n'),
    )
  })

  test('unitHits: an evidence that holds a sign-off command, a fence or a line break stays one line the launch guard passes', () => {
    const evidence = 'Bash: git push --force origin x\n```\ngit reset --hard > task-queue.json; force-push the branch'
    const lines = [line('check', { rule: 'helper-by-hand', evidence }), line('turn', { units: ['Alpha unit'], inherited: false, reads: {}, lines: 2 })]
    const text = unitHits(lines, { unit: 'Alpha unit' })
    expect(text.split('\n').length).toBe(4)
    expect(signoffLint(`Review in the foreground.\n\n${text}\n\nReport.\n`).refusal).toBe(undefined)
    expect(signoffLint(`Review.\n\n${evidence}\n`).refusal).toContain('sign-off guard')
    expect(unitHits(lines, { unit: 'Beta unit' })).toBe('None: the record holds no mechanical check hit for this unit.')
  })

  test('fillTemplate: a value that looks like a placeholder or a replacement pattern stays as it is', () => {
    expect(fillTemplate('{unit} and {unit}', { unit: "a {b} $& $1" })).toEqual({ text: 'a {b} $& $1 and a {b} $& $1' })
    expect(fillTemplate('{a} {b} {a}', { a: '' })).toEqual({ unfilled: ['a', 'b'] })
  })
})
