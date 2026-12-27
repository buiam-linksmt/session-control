// The orchestrator's record (record.ts, record-checks.ts and their wiring in register.tsx): the whole plugin on
// mock-world.ts, then the pure parts. No session is started and no model asked.

import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { commandsOf } from '../hooks/guard'
import { RECORD_MAX_BYTES, callOutcome, compactInput, isCounted, lastTurn, noteUnits, noticeFields, parseRecord, promptSource, recordText, rotatedFiles, rotatedName, toolFields, unitRecordText } from '../hooks/record'
import type { RecordLine, Seen } from '../hooks/record'
import { directWork, helperByHand, isGitChange, launchNoSection, manyOwnCommands, offerEnding, statusBlock, turnChecks, twoQuestions } from '../hooks/record-checks'
import type { CheckPlaces } from '../hooks/record-checks'
import { HOME, OPTIONS, ORCH, REGISTRY, mockWorld, seedLiveWorker } from './mock-world'
import type { World } from './mock-world'
import { echoPrompt, seedOrch, startOrch, storeOf } from './notice-kit'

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
    expect(all).toContain('tool record_decision section=Alpha unit id=alpha-2 -> ok')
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
    expect(compactInput('queue_task', { action: 'add', id: 'q1', title: 'T', note: 'N' })).toEqual({ action: 'add', id: 'q1' })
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
    expect(callOutcome({ result: 'x' })).toEqual({ outcome: 'ok' })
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
  const made = toolFields(name, input, outcome === 'ok' ? { outcome } : { outcome, text: 'why' })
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

describe('guard.ts: commandsOf', () => {
  const run = (command: string, dialect: 'bash' | 'powershell' = 'bash') => commandsOf(command, dialect).map(one => [one.name, ...one.args, ...one.dirs.map(dir => `@${dir}`)].join(' '))
  test('names, arguments and the cd in force', () => {
    expect(run('cd /a && ls -l; (cd b; pwd); pwd')).toEqual(['cd /a', 'ls -l @/a', 'cd b @/a', 'pwd @/a @b', 'pwd @/a'])
    expect(run('timeout -k 5 60 nice -n 10 git status')).toEqual(['git status'])
    expect(run('echo "$(git log)"')).toEqual(['git log', 'echo $(git log)'])
    expect(run('Set-Location C:\\x; git add .', 'powershell')).toEqual(['set-location C:\\x', 'git add . @C:\\x'])
  })
})
