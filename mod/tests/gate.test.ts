// The instruction gate (gate.ts and its wiring in register.tsx): the pure parts, then the whole plugin on mock-world.ts
// with the model faked at `model.complete`. No real model is asked.

import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { ModelCompleteInput, On } from 'claude-code'

import { GATE_RETRY_MS, addedUnits, corpusFile, corpusView, editedText, gatePlaces, gateQuestion, locate, parseAnswer, parseGateState, tieFindings, unitsOf } from '../hooks/gate'
import { HOME, OPTIONS, ORCH, mockWorld } from './mock-world'
import type { World } from './mock-world'
import { echoPrompt, noticeLines, poll, seedOrch, startOrch, storeOf, userPrompt } from './notice-kit'
import type { Store } from './notice-kit'

const GATED = { ...OPTIONS, instructionGate: true }
const RULES = `${ORCH}/CLAUDE.md`
const USER = `${HOME}/.claude/CLAUDE.md`
const DECISIONS = `${ORCH}/agreed-decisions.md`
const MEMORY = `${HOME}/.claude/projects/-w-orch/memory`
const NOTE = `${MEMORY}/pushes.md`
const LOG = `${ORCH}/gate-log.jsonl`

const RULES_TEXT = '# Role: Session Orchestrator\n\n## Rules\n\n- Never push to main without asking.\n- Report every failure with its output.\n'
const DECISIONS_TEXT = '# Agreed decisions\n\n## Standing\npush-1. Pushes of feature branches need no question.\n\n## Unit\nunit-1. The parser stays.\n'
const DUPLICATE = 'Do not push to main before you have asked.'

const finding = (over: Record<string, unknown> = {}) => ({ kind: 'duplicate', new_text: DUPLICATE, existing_file: RULES, existing_lines: '99', existing_text: 'Never push to main without asking.', why: 'Both forbid the same push.', ...over })
const answered = (findings: unknown[]) => ({ isAnswered: true, text: JSON.stringify({ findings }), usage: {} })
const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

type Fake = { asked: ModelCompleteInput[]; answer: (e: ModelCompleteInput) => unknown }
type Setup = { world: World; model: Fake; store: Store }

/** The orchestrator with its corpus; the file tools write their file, a Bash command runs `shell`. */
function setup(on: On, stored: Record<string, unknown> = {}): Setup {
  const world = mockWorld(on)
  const store = storeOf(on, stored)
  const model: Fake = { asked: [], answer: () => answered([]) }
  on('model.complete', (($: unknown, e: ModelCompleteInput) => {
    model.asked.push(e)
    return { value: { usage, ...(model.answer(e) as object) } }
  }) as never)
  echoPrompt(on)
  seedOrch(world)
  world.files.set(RULES, RULES_TEXT)
  world.files.set(USER, '# User\n\nAnswer in the language of the user.\n')
  world.files.set(DECISIONS, DECISIONS_TEXT)
  world.files.set(NOTE, '---\nname: pushes\ndescription: how pushes go\n---\n\nAsk before a push to main.\n')
  world.files.set(`${MEMORY}/MEMORY.md`, '- [Pushes](pushes.md)\n')
  world.onPassed = (tool, input) => {
    if (tool === 'Bash') return
    const path = String(input.file_path)
    const text = editedText(tool, input, world.files.get(path))
    if (text !== undefined) world.files.set(path, text)
  }
  return { world, model, store }
}

type Answer = { result?: unknown; deny?: string; context?: readonly string[] }
const call = ($: Engine, tool: string, input: object) => $.tool.call({ tool, ...input } as never) as Promise<Answer>
const append = ($: Engine, line: string, path = RULES) => call($, 'Edit', { file_path: path, old_string: '- Report every', new_string: `- ${line}\n- Report every` })
const override = ($: Engine, ids: string[], reason = 'It is another case.') => call($, 'mcp__session-control__gate_override', { ids, reason })
const logOf = (world: World) => (world.files.get(LOG) ?? '').split('\n').filter(line => line !== '').map(line => JSON.parse(line) as Record<string, unknown> & { findings: Record<string, string>[] })
const idOf = (text: string | undefined) => /\[(g-[0-9a-f]{8})\]/.exec(text ?? '')?.[1] ?? ''
const edits = (world: World) => world.passed.filter(one => one.tool !== 'Bash')

describe('before an edit', () => {
  test('a duplicate is refused with the existing rule named, at its line in the file as it stands, and nothing is written', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => answered([finding()])
    await startOrch($)
    const refused = await append($, DUPLICATE)
    expect(refused.deny).toContain(`restates ${RULES}:5: "Never push to main without asking."`)
    expect(refused.deny).toContain(DUPLICATE)
    expect(refused.deny).toContain('Both forbid the same push.')
    expect(refused.deny).toContain('merging into the rule named')
    expect(refused.deny).toContain('gate_override')
    expect(idOf(refused.deny)).not.toBe('')
    expect(edits(world)).toEqual([])
    expect(world.files.get(RULES)).toBe(RULES_TEXT)
    expect(logOf(world)).toMatchObject([{ trigger: 'edit', file: RULES, decision: 'refused', findings: [{ id: idOf(refused.deny), kind: 'duplicate', existing: `${RULES}:5` }] }])
  })

  test('an edit without a finding passes; the question holds the corpus with line numbers, the added text apart', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    await startOrch($)
    const passed = await append($, 'Name the branch in every report.')
    expect(passed.deny).toBe(undefined)
    expect(passed.context).toBe(undefined)
    expect(world.files.get(RULES)).toContain('- Name the branch in every report.')
    expect(model.asked.length).toBe(1)
    const asked = model.asked[0] as ModelCompleteInput
    expect(asked.model).toBe('claude-sonnet-5-6')
    expect(asked.timeoutMs).toBe(60_000)
    const [corpus = '', added = ''] = asked.prompt.split('<added_text')
    expect(added).toContain('Name the branch in every report.')
    expect(corpus).not.toContain('Name the branch in every report.')
    expect(corpus).toContain('5: - Never push to main without asking.')
    expect(corpus).toContain('7: - Report every failure with its output.')
    expect(corpus).toContain('4: push-1. Pushes of feature branches need no question.')
    expect(corpus).toContain('6: Ask before a push to main.')
    expect(corpus).toContain('Answer in the language of the user.')
    expect(corpus).not.toContain('The parser stays.')
    expect(corpus).not.toContain('MEMORY.md')
    expect(logOf(world)).toMatchObject([{ trigger: 'edit', decision: 'passed', findings: [] }])
    // The next prompt finds nothing left to check.
    await userPrompt($)
    expect(model.asked.length).toBe(1)
  })

  test('a deletion, a re-wrap and an edit of MEMORY.md ask no model and leave no log line', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    await startOrch($)
    await call($, 'Edit', { file_path: RULES, old_string: 'Report every failure with its output.', new_string: 'Report every failure\n  with its output.' })
    await call($, 'Edit', { file_path: RULES, old_string: '- Never push to main without asking.\n', new_string: '' })
    await call($, 'Write', { file_path: `${MEMORY}/MEMORY.md`, content: '- [New](new.md)\n' })
    await call($, 'Write', { file_path: NOTE, content: '---\nname: other\ndescription: how pushes go\n---\nAsk before a\npush to main.\n' })
    expect(edits(world).length).toBe(4)
    await userPrompt($)
    expect(model.asked).toEqual([])
    expect(world.files.has(LOG)).toBe(false)
  })

  test('a file outside the corpus goes straight on; so do the unit sections of the decisions file', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    await startOrch($)
    for (const path of ['/w/work/CLAUDE.md', `${ORCH}/README.md`, `${MEMORY}/deep/x.md`, `${ORCH}/notes.txt`]) await call($, 'Write', { file_path: path, content: DUPLICATE })
    await call($, 'Edit', { file_path: DECISIONS, old_string: 'The parser stays.', new_string: `The parser stays. ${DUPLICATE}` })
    expect(edits(world).length).toBe(5)
    expect(model.asked).toEqual([])
  })

  test('a new memory note and another spelling of a corpus path are checked', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => answered([finding()])
    await startOrch($)
    expect((await call($, 'Write', { file_path: `${MEMORY}/new.md`, content: `${DUPLICATE}\n` })).deny).toContain('is refused')
    expect((await append($, DUPLICATE, `${ORCH}/../orch/./CLAUDE.md`)).deny).toContain('is refused')
    expect(edits(world)).toEqual([])
    expect(logOf(world).map(one => one.trigger)).toEqual(['write', 'edit'])
  })
})

describe('record_decision', () => {
  const record = ($: Engine, section: string) => call($, 'mcp__session-control__record_decision', { section, id: 'new-1', text: DUPLICATE })

  test('a Standing section is checked and refused, any other section is not checked', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => answered([finding()])
    await startOrch($)
    expect((await record($, 'Standing')).deny).toContain(`restates ${RULES}:5`)
    expect((await record($, 'Standing: pushes')).deny).toContain('is refused')
    expect(world.files.get(DECISIONS)).toBe(DECISIONS_TEXT)
    expect(model.asked.length).toBe(2)
    expect((await record($, 'Unit')).result).toContain('recorded new-1 in Unit')
    expect(model.asked.length).toBe(2)
    expect(logOf(world).map(one => [one.trigger, one.decision])).toEqual([['decision', 'refused'], ['decision', 'refused']])
  })

  test('without a finding it is written; an unchecked one says so in its result', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    await startOrch($)
    expect((await record($, 'Standing')).result).toBe('agreed-decisions.md: recorded new-1 in Standing.')
    model.answer = () => ({ isAnswered: false, reason: 'api-error', status: 529 })
    const unchecked = await call($, 'mcp__session-control__record_decision', { section: 'Standing', id: 'new-2', text: 'Name every branch by its ticket.' })
    expect(unchecked.result).toContain('recorded new-2 in Standing')
    expect(unchecked.result).toContain('was not checked (the model call failed: api-error)')
    expect(world.files.get(DECISIONS)).toContain('new-2. Name every branch by its ticket.')
  })
})

describe('after a command', () => {
  test('a corpus file it changed gets the findings after its result, once', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => answered([finding()])
    await startOrch($)
    world.onPassed = () => world.files.set(NOTE, `${world.files.get(NOTE) ?? ''}\n${DUPLICATE}\n`)
    const ran = await call($, 'Bash', { command: 'echo x >> note' })
    expect(ran.result).toBe('Command running in background with ID: mock')
    expect(ran.context?.join('\n')).toContain(`this command changed ${NOTE}`)
    expect(ran.context?.join('\n')).toContain(`restates ${RULES}:5`)
    expect(ran.context?.join('\n')).toContain('Before the turn ends')
    expect(logOf(world)).toMatchObject([{ trigger: 'command', file: NOTE, decision: 'reported' }])
    const known = idOf(ran.context?.join('\n'))
    expect((await override($, [known])).result).toContain(known)
    expect(noticeLines(await userPrompt($)).filter(line => line.includes('instruction-gate'))).toEqual([])
    expect(model.asked.length).toBe(1)
  })

  test('a command that changes nothing asks no model, reads no file and adds nothing', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    await startOrch($)
    expect((await call($, 'Bash', { command: 'ls' })).context).toBe(undefined)
    world.onPassed = () => world.files.set(`${ORCH}/README.md`, DUPLICATE)
    expect((await call($, 'Bash', { command: 'cp a b' })).context).toBe(undefined)
    expect(model.asked).toEqual([])
    expect(world.files.has(LOG)).toBe(false)
  })
})

describe('the backstop', () => {
  test('a change nobody checked is told at the next prompt, once; the first run tells nothing', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => answered([finding()])
    await startOrch($)
    expect(noticeLines(await userPrompt($))).toEqual([])
    expect(model.asked).toEqual([])
    world.files.set(NOTE, `${world.files.get(NOTE) ?? ''}\n${DUPLICATE}\n`)
    const told = noticeLines(await userPrompt($))
    expect(told.length).toBe(1)
    expect(told[0]).toContain(`session-control notice: instruction-gate: ${NOTE} was changed outside the gate: duplicate [g-`)
    expect(told[0]).toContain(`restates ${RULES}:5`)
    expect(noticeLines(await userPrompt($))).toEqual([])
    expect(model.asked.length).toBe(1)
    expect(logOf(world)).toMatchObject([{ trigger: 'backstop', file: NOTE, decision: 'reported' }])
  })

  test('a reload with the stored snapshot tells only what changed since', { options: GATED }, async ($, on) => {
    const views = { [RULES]: RULES_TEXT, [USER]: '# User\n\nAnswer in the language of the user.\n', [NOTE]: 'Ask before a push to main.\n', [DECISIONS]: corpusView(gatePlaces(ORCH, `${HOME}/.claude`), DECISIONS, DECISIONS_TEXT) }
    const files = Object.fromEntries(Object.entries(views).map(([path, text]) => [path, { stamp: 'old', text }]))
    const { world, model } = setup(on, { [`gate:${ORCH}`]: { files, verdicts: [], overrides: [], untold: [] } })
    world.files.set(NOTE, `Ask before a push to main.\n\n${DUPLICATE}\n`)
    model.answer = () => answered([finding()])
    await startOrch($)
    expect(noticeLines(await userPrompt($)).length).toBe(1)
    expect(model.asked.length).toBe(1)
  })
})

describe('gate_override', () => {
  test('the same edit passes once, the other findings still refuse; the override is logged and told at the next prompt', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    const second = finding({ kind: 'conflict', existing_text: 'Report every failure with its output.', why: 'Another reason.' })
    model.answer = () => answered([finding(), second])
    await startOrch($)
    const refused = await append($, DUPLICATE)
    const ids = [...(refused.deny ?? '').matchAll(/\[(g-[0-9a-f]{8})\]/g)].map(one => one[1] ?? '')
    expect(ids.length).toBe(2)
    expect((await override($, ids.slice(0, 1))).result).toContain("State the override and its reason in this turn's summary")
    const again = await append($, DUPLICATE)
    expect(again.deny).toContain(ids[1] ?? '-')
    expect(again.deny).not.toContain(ids[0] ?? '-')
    await override($, ids.slice(1), 'No situation asks for both.')
    expect((await append($, DUPLICATE)).deny).toBe(undefined)
    expect(world.files.get(RULES)).toContain(DUPLICATE)
    // One question in all: the repeats have their verdict.
    expect(model.asked.length).toBe(1)
    expect(logOf(world).map(one => one.decision)).toEqual(['refused', 'overridden', 'refused', 'overridden', 'passed'])
    expect(logOf(world)[3]).toMatchObject({ trigger: 'edit', file: RULES, reason: 'No situation asks for both.', findings: [{ id: ids[1], kind: 'conflict' }] })
    const told = noticeLines(await userPrompt($))
    expect(told).toEqual([`session-control notice: gate-override: override of ${ids[0]} recorded: It is another case.`, `session-control notice: gate-override: override of ${ids[1]} recorded: No situation asks for both.`])
    expect(noticeLines(await userPrompt($))).toEqual([])
    // Spent: the same text taken out and added again is refused again.
    await call($, 'Edit', { file_path: RULES, old_string: `- ${DUPLICATE}\n`, new_string: '' })
    expect((await append($, DUPLICATE)).deny).toContain(ids[0] ?? '-')
  })

  test('an override outlives an answer worded otherwise and a call that failed; an unknown id or no reason is refused', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => answered([finding()])
    await startOrch($)
    const id = idOf((await append($, DUPLICATE)).deny)
    expect((await override($, ['g-00000000'])).deny).toContain('unknown finding id g-00000000')
    expect((await override($, [id], ' ')).deny).toContain('needs a reason')
    expect((await override($, [])).deny).toContain('needs ids')
    expect(logOf(world).length).toBe(1)
    await override($, [id])
    // The corpus changed meanwhile, so the model is asked again and quotes less of the same rule.
    await call($, 'Edit', { file_path: USER, old_string: 'Answer in the language of the user.', new_string: '' })
    model.answer = () => answered([finding({ existing_text: 'Never push to main', why: 'Said otherwise.' })])
    expect((await append($, DUPLICATE)).deny).toBe(undefined)
    expect(model.asked.length).toBe(2)
  })
})

describe('no answer from the model', () => {
  for (const [name, answer, said] of [
    ['a time out', () => ({ isAnswered: false, reason: 'aborted' }), 'the model did not answer within 60 s'],
    ['an unreadable answer', () => ({ isAnswered: true, text: 'No findings, all good.' }), 'the model answered no readable JSON'],
    ['a refused call', () => { throw new Error('model blocked') }, 'the model call failed'],
  ] as const) {
    test(`${name} lets the edit pass, says so, logs unchecked, and the next prompt checks it`, { options: GATED }, async ($, on) => {
      const { world, model } = setup(on)
      model.answer = answer
      await startOrch($)
      const passed = await append($, DUPLICATE)
      expect(passed.deny).toBe(undefined)
      expect(passed.context?.join('\n')).toContain(`the text added to ${RULES} was not checked (${said}`)
      expect(world.files.get(RULES)).toContain(DUPLICATE)
      expect(logOf(world)).toMatchObject([{ trigger: 'edit', decision: 'unchecked' }])
      model.answer = () => answered([finding()])
      expect(noticeLines(await userPrompt($))[0]).toContain('instruction-gate')
      expect(logOf(world).map(one => one.decision)).toEqual(['unchecked', 'reported'])
    })
  }

  test('a backstop check that fails is told, and the next prompts are not held for 5 minutes', { options: GATED }, async ($, on) => {
    const { world, model } = setup(on)
    model.answer = () => ({ isAnswered: false, reason: 'aborted' })
    await startOrch($)
    world.files.set(NOTE, `${DUPLICATE}\n`)
    expect(noticeLines(await userPrompt($))[0]).toContain('was not checked')
    await userPrompt($)
    expect(model.asked.length).toBe(1)
    await poll(world, GATE_RETRY_MS / 1000, 60)
    model.answer = () => answered([finding()])
    expect(noticeLines(await userPrompt($)).filter(line => line.includes('outside the gate')).length).toBe(1)
    expect(model.asked.length).toBe(2)
  })
})

describe('where it is off', () => {
  const quiet = async ($: Engine, { world, model }: Setup) => {
    model.answer = () => answered([finding()])
    expect((await append($, DUPLICATE)).deny).toBe(undefined)
    world.onPassed = () => world.files.set(NOTE, `${DUPLICATE}\n`)
    expect((await call($, 'Bash', { command: 'x' })).context).toBe(undefined)
    await userPrompt($)
    expect(model.asked).toEqual([])
    expect(world.files.has(LOG)).toBe(false)
    expect(world.tools.map(one => one.name)).not.toContain('gate_override')
  }

  test('outside the orchestrator session', { options: { ...GATED, orchestratorDir: '' } }, async ($, on) => {
    const all = setup(on)
    all.world.files.set('/w/work/CLAUDE.md', '# Something else\n')
    await $.session.start({ cwd: '/w/work', surface: null, isInteractive: true } as never)
    await quiet($, all)
  })

  test('with the option off', { options: { ...GATED, instructionGate: false } }, async ($, on) => {
    const all = setup(on)
    await startOrch($)
    await quiet($, all)
  })
})

describe('gate.ts', () => {
  test('addedUnits: whole new sentences only; renumbering, deleted words and a moved item add nothing; a second copy does', () => {
    const texts = (before: string, after: string, isDecisions = false) => addedUnits(before, after, isDecisions).map(unit => unit.key)
    expect(texts('One rule here. Two rules here.', 'One rule here. A new one. Two rules here.')).toEqual(['A new one.'])
    expect(texts('1. First item.\n2. Second item.', '1. Second item.\n2. First item.')).toEqual([])
    expect(texts('Always stop and report the failure.', 'Always report the failure.')).toEqual([])
    expect(texts('- One rule here.\n', '- One rule here.\n- One rule here.\n')).toEqual(['One rule here.'])
    expect(texts('x-1. Old line', 'x-1. Old line\nx-2. New line', true)).toEqual(['New line'])
    expect(texts('---\nname: a\nmodified: 1\n---\nBody text.', '---\nname: a\nmodified: 2\n---\nBody text.')).toEqual([])
    expect(texts('Push after asking.', 'Never push after asking.')).toEqual(['Never push after asking.'])
  })

  test('unitsOf keeps the place of each unit', () => {
    const text = '# Head\n\n- An item that\n  wraps. Then more.\n'
    expect(unitsOf(text).map(unit => text.slice(unit.start, unit.end))).toEqual(['# Head', 'An item that\n  wraps.', 'Then more.'])
  })

  test('editedText: what each tool leaves; a call that cannot succeed is undefined', () => {
    expect(editedText('Edit', { old_string: 'a', new_string: '$&' }, 'xax')).toBe('x$&x')
    expect(editedText('Edit', { old_string: 'a', new_string: 'b' }, 'aa')).toBe(undefined)
    expect(editedText('Edit', { old_string: 'a', new_string: 'b', replace_all: true }, 'aa')).toBe('bb')
    expect(editedText('Edit', { old_string: 'z', new_string: 'b' }, 'aa')).toBe(undefined)
    expect(editedText('Edit', { old_string: '', new_string: 'b' }, undefined)).toBe('b')
    expect(editedText('MultiEdit', { edits: [{ old_string: 'a', new_string: 'b' }, { old_string: 'b', new_string: 'c' }] }, 'a')).toBe('c')
  })

  test('corpusFile and corpusView: the four files, the notes but the index, the Standing sections at their own lines', () => {
    const places = gatePlaces('/o/my_dir', '/h/.claude')
    const same = (a: string, b: string) => a === b
    expect(places.memoryDir).toBe('/h/.claude/projects/-o-my-dir/memory')
    expect(corpusFile(places, '/h/.claude/CLAUDE.md', same)).toBe(places.user)
    expect(corpusFile(places, `${places.memoryDir}/a.md`, same)).toBe(`${places.memoryDir}/a.md`)
    expect(corpusFile(places, `${places.memoryDir}/MEMORY.md`, same)).toBe(undefined)
    expect(corpusView(places, places.decisions, '# D\n## Unit\na\n## Standing: x\nb\n## Other\nc')).toBe('\n\n\n## Standing: x\nb\n\n')
  })

  test('the shared part of the question stays the same while one file is edited', () => {
    const corpus = new Map([['/a', 'One rule.'], ['/b', 'Two rules.']])
    const one = gateQuestion(corpus, '/b', 'Two rules. New rule.', addedUnits('Two rules.', 'Two rules. New rule.'))
    const two = gateQuestion(corpus, '/b', 'Two rules. Other rule.', addedUnits('Two rules.', 'Two rules. Other rule.'))
    expect(one.shared).toBe(two.shared)
    expect(one.own).not.toBe(two.own)
  })

  test('parseAnswer takes JSON inside other text and refuses another shape', () => {
    expect(parseAnswer('```json\n{"findings": []}\n```')).toEqual([])
    expect(parseAnswer('{"findings": [{"kind": "odd"}]}')).toBe(undefined)
    expect(parseAnswer('{"findings": ')).toBe(undefined)
  })

  test('tieFindings drops what names no corpus text; locate reads over line breaks', () => {
    const corpus = new Map([['/o/a.md', 'First.\nThe rule\nis here.']])
    const raw = { kind: 'duplicate' as const, new_text: 'n', existing_lines: '1', why: 'w' }
    const tie = (existing_file: string, existing_text: string) => tieFindings([{ ...raw, existing_file, existing_text }], corpus, corpus, 'Added text here.', () => false)
    expect(tie('a.md', 'The rule is here.').map(one => [one.file, one.lines])).toEqual([['/o/a.md', '2-3']])
    expect(tie('/nowhere.md', 'not there')).toEqual([])
    expect(tie('/o/a.md', 'Added text here.')).toEqual([])
    expect(locate('a (b) c', '(b) … zz')?.lines).toBe('1')
  })

  test('a damaged stored state counts as none', () => {
    expect(parseGateState({ files: { a: 1 } })).toBe(undefined)
    expect(parseGateState(undefined)).toBe(undefined)
    expect(parseGateState({ files: {} })).toEqual({ files: {}, verdicts: [], overrides: [], untold: [] })
  })
})
