// The in-session agents' rows (agents.ts and their wiring in register.tsx): the pure steps, then the whole plugin on
// mock-world.ts. No agent is started and no model asked.

import { describe, expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { agentAnswered, agentNotified, agentResumed, agentRowText, agentStarted, agentsAfterTurn, shownAgents } from '../hooks/agents'
import { mountPane } from './hooks-kit'
import { OPTIONS, mockWorld } from './mock-world'
import { echoPrompt, poll, seedOrch, startOrch, storeOf } from './notice-kit'

const ID = 'a80e7f2e59c4e805f'
const launched = { result: { status: 'async_launched', agentId: ID, description: 'Build the mod' } }
/** A task notification as the engine writes it; the report may quote another usage. */
const notification = (id = ID) =>
  `<task-notification>\n<task-id>${id}</task-id>\n<status>completed</status>\n<summary>Agent "Build the mod" finished</summary>\n<result>as in <usage><subagent_tokens>1</subagent_tokens></usage></result>\n<usage><subagent_tokens>73142</subagent_tokens><tool_uses>5</tool_uses><duration_ms>43396</duration_ms></usage>\n</task-notification>`
const running = agentAnswered(agentStarted([], 'call', { description: 'Build the mod' }), 'call', launched)

describe('agents.ts', () => {
  test('a background agent: running under its own id, returned with the usage told, gone after the turn, running again on a message', () => {
    expect(running).toEqual([{ id: ID, description: 'Build the mod', state: 'running' }])
    expect(agentsAfterTurn(running)).toEqual(running)
    const back = agentNotified(running, ID, notification())
    expect(back).toEqual([{ id: ID, description: 'Build the mod', state: 'returned', usage: { tokens: 73142, toolUses: 5, durationMs: 43396 } }])
    expect(agentRowText(back[0] as never)).toBe('agent: Build the mod | returned | 73142 tokens, 5 tool uses, 43s')
    const gone = agentsAfterTurn(back)
    expect(shownAgents(gone)).toEqual([])
    expect(agentResumed(gone, ID)).toEqual(running)
    expect(agentNotified(running, 'other', notification('other'))).toEqual(running)
  })
  test('a foreground agent, a refused call, an answer without figures, an agent addressed by name', () => {
    const started = agentStarted([], 'call', { description: 'Look', name: 'scout' })
    expect(agentAnswered(started, 'call', { result: { status: 'completed', agentId: 'a1', totalTokens: 10, totalToolUseCount: 1, totalDurationMs: 65_000 } }).map(agentRowText)).toEqual(['agent: Look | returned | 10 tokens, 1 tool use, 1m05s'])
    expect(agentAnswered(started, 'call', { deny: 'no' })).toEqual([])
    expect(agentAnswered(started, 'call', {}).map(agentRowText)).toEqual(['agent: Look | returned'])
    expect(agentResumed(agentsAfterTurn(agentAnswered(started, 'call', {})), 'scout').map(row => row.state)).toEqual(['running'])
  })
})

describe('the rows through the plugin', () => {
  const call = ($: Engine, tool: string, input: object = {}) => $.tool.call({ tool, ...input } as never) as Promise<{ result?: string }>
  const listed = async ($: Engine) => {
    const texts = [await call($, 'mcp__session-control__list_sessions'), await call($, 'mcp__session-control__panel_snapshot')].map(one => String(one.result))
    return texts.map(text => text.split('\n').filter(line => line.includes('agent: ')).map(line => line.replace(/^[-\s]+/, '')))
  }
  const end = ($: Engine, agentId?: string) => $.turn.complete({ answer: 'x', reason: 'answer', durationMs: 1, isAborted: false, turnId: 't', ...(agentId === undefined ? {} : { agentId }) } as never)

  test('list_sessions, panel_snapshot and the pane show the same row: running, returned with its usage, gone at the turn\'s end, back on a message', { options: { ...OPTIONS, unitRecord: false } }, async ($, on) => {
    const world = mockWorld(on)
    storeOf(on)
    echoPrompt(on)
    on('turn.complete', ($, e) => ({ text: e.answer }))
    on('tool.call', { tool: 'Agent' } as never, (() => launched) as never)
    on('tool.call', { tool: 'SendMessage' } as never, (() => ({ result: 'sent' })) as never)
    seedOrch(world, { entries: [], queue: [], points: [] })
    await startOrch($)
    await poll(world, 5)
    const both = async (row: string[]) => expect(await listed($)).toEqual([row, row])
    await both([])
    await call($, 'Agent', { description: 'Build the mod', prompt: 'x' })
    // An agent's own agent is not the main loop's.
    await call($, 'Agent', { description: 'Nested', prompt: 'x', agentId: ID })
    await both(['agent: Build the mod | running'])
    const ui = await mountPane($)
    expect((await ui.findAll({ type: 'Text' })).map(one => one.text)).toContain('  agent: Build the mod | running')
    await end($)
    await both(['agent: Build the mod | running'])
    await $.prompt.submit({ text: notification(), wait: false, origin: { kind: 'task-notification' } } as never)
    await end($, ID)
    await both(['agent: Build the mod | returned | 73142 tokens, 5 tool uses, 43s'])
    await end($)
    await both([])
    await call($, 'SendMessage', { to: ID, message: 'go on' })
    await both(['agent: Build the mod | running'])
  })
})
