// A resumed run's own cost beside its session's total (core.ts: withCostBefore, runCostText): the registry entry a resume
// leaves, then read_result and the completion note through the plugin on mock-world.ts.

import { describe, expect, test } from 'claude-code/testing'

import { registerEntry, runCostText, withCostBefore } from '../hooks/core'
import type { SessionEntry } from '../types'
import { HOME, OPTIONS, REGISTRY, mockWorld, seedLiveWorker } from './mock-world'
import { echoPrompt, seedOrch, startOrch, storeOf, userPrompt } from './notice-kit'

const SID = 'aaaaaaaa-0000-4000-8000-000000000001'

describe('the cost before a run', () => {
  const resumed = (entry: object) => {
    const text = JSON.stringify([{ session_id: SID, title: 'T', ...entry }])
    return (JSON.parse((registerEntry(text, withCostBefore(text, { session_id: SID, pid: 7 }, 'resume'), 'resume') as { text: string }).text) as SessionEntry[])[0]
  }
  test('a resume keeps the total of the run before; one without a cost leaves none', () => {
    expect(resumed({ outcome: { kind: 'clean', summary: 's', costUsd: 13.86 } })).toEqual({ session_id: SID, title: 'T', pid: 7, cost_before_usd: 13.86 })
    expect(resumed({ outcome: { kind: 'killed', summary: 's' }, cost_before_usd: 5 })).toEqual({ session_id: SID, title: 'T', pid: 7, cost_before_usd: null })
    expect(resumed({ outcome: { kind: 'killed', summary: 's' } })).toEqual({ session_id: SID, title: 'T', pid: 7 })
    // Registered a second time for the same run.
    expect(resumed({ cost_before_usd: 5 })?.cost_before_usd).toBe(5)
    expect(withCostBefore('not json', { session_id: SID }, 'resume')).toEqual({ session_id: SID })
  })
  test('told only when both figures are known and fit together', () => {
    expect(runCostText({ cost_before_usd: 13.86 }, 16.98)).toBe('run 3.12 USD, session 16.98 USD')
    for (const [entry, total] of [[{}, 3], [{ cost_before_usd: null }, 3], [{ cost_before_usd: 5 }, undefined], [{ cost_before_usd: 5 }, 4]] as const) expect(runCostText(entry, total)).toBe(undefined)
  })
  test('in read_result and in the completion note', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    storeOf(on)
    echoPrompt(on)
    seedOrch(world, { queue: [], points: [] })
    world.files.set(REGISTRY, JSON.stringify([seedLiveWorker(world, SID, { title: 'Alpha work', cost_before_usd: 13.86 })]))
    world.files.set(`${HOME}/.claude/session-control/runs/live.json`, JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'All done, the parser is in place and tested.', total_cost_usd: 16.98 }))
    await startOrch($)
    world.table.procs.delete(4101)
    await world.clock.advance(5000)
    await world.clock.advance(5000)
    const sent = await userPrompt($)
    expect((sent.context ?? []).join('\n')).toContain('Alpha work: clean: All done, the parser is in place and tested. (run 3.12 USD, session 16.98 USD)')
    const answer = (await $.tool.call({ tool: 'mcp__session-control__read_result', session_id: SID } as never)) as { result?: string }
    expect(answer.result).toContain('run: run 3.12 USD, session 16.98 USD, duration')
  })
})
