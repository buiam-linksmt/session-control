// audit_state: the findings of hooks/audit.ts, one fixture per kind, their order and bound; then the tool through the
// plugin on the mock engine (the listings by $.fs.list, git as a process with read commands only, nothing written),
// with git there, missing, and the directory no repository.

import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { INSTRUCTIONS_MAX_BYTES, INSTRUCTIONS_MAX_LINES, MAX_FINDINGS, ORCHESTRATOR_HEADING, auditFindings, auditText, backupKind, decisionSections, instructionsFindings, licenceWait, lineCount, utf8Bytes } from '../hooks/audit'
import type { AuditInput } from '../hooks/audit'
import { parseProcFacts } from '../hooks/core'
import { nodeAnswer } from './fake-helper'
import { NOW_MS, worldPath } from './fixtures'
import { machineBase } from './mock-world'

const SID_LIVE = 'a1a1a1a1-1111-4111-8111-111111111111'
const SID_DONE = 'd0d0d0d0-2222-4222-8222-222222222222'
const SID_UNREP = 'e0e0e0e0-3333-4333-8333-333333333333'
const SID_KEPT = 'f0f0f0f0-4444-4444-8444-444444444444'
const SID_DEAD = 'b0b0b0b0-5555-4555-8555-555555555555'
const SID_RETIRED = 'c0c0c0c0-6666-4666-8666-666666666666'
const DAY = 86_400_000

/** The audit's own clock (the points' dates are local dates of it), and in epoch seconds. */
const NOW = Date.UTC(2026, 0, 10, 12)
const NOWS = NOW / 1000

/** The probe: the live worker's proof only (the dead one's pid is gone). */
const FACTS = parseProcFacts([['A', 4101, 'claude', 5000, 5000, SID_LIVE].join('\t'), ['T', SID_KEPT, NOWS - 30 * 3600].join('\t')].join('\n'))

const ENTRIES = [
  { title: 'live worker', pid: 4101, session_id: SID_LIVE, name: 'w-live-1', config_dir: '/c', cwd: '/w/live' },
  { title: 'clean done', session_id: SID_DONE, config_dir: '/c', reported: true, result_file: '/r/20261010-done.json', err_file: '/r/20261010-done.err', outcome: { kind: 'clean', summary: 'clean: ok' }, ended_at: NOWS - 3600 },
  { title: 'unreported', session_id: SID_UNREP, config_dir: '/c', reported: false, outcome: { kind: 'chatter', summary: 'chatter: x' }, ended_at: NOWS - 600 },
  { title: 'kept long', session_id: SID_KEPT, config_dir: '/c', reported: true, keep: true, outcome: { kind: 'clean', summary: 'clean: ok' }, ended_at: NOWS - 7 * 3600 },
  { title: 'dead unharvested', pid: 4102, session_id: SID_DEAD, config_dir: '/c', result_file: '/r/20261010-dead.json' },
]

const QUEUE = {
  tasks: [
    { id: 'q-blocked', title: 'Blocked task', status: 'blocked' },
    { id: 'q-run-none', title: 'Running with no session', status: 'running' },
    { id: 'q-run-live', title: 'Running with the live one', status: 'running', note: `session ${SID_LIVE.slice(0, 8)}` },
    { id: 'q-wait-done', title: 'Waits on the clean one', status: 'queued', waits_for: `session ${SID_DONE.slice(0, 8)} to finish` },
    { id: 'q-wait-retired', title: 'Waits on a retired one', status: 'queued', waits_for: SID_RETIRED },
    { id: 'q-wait-text', title: 'Waits on a step', status: 'queued', waits_for: 'mod step 2' },
    { id: 'q-done', title: 'Finished task', status: 'done' },
  ],
}

const POINTS = {
  points: [
    { id: 'old', status: 'open', title: 'An old question', raised: '2026-01-01' },
    { id: 'fresh', status: 'open', title: 'A fresh question', raised: '2026-01-07' },
    { id: 'held', status: 'open', hold: true, title: 'A held question', raised: '2026-01-07' },
    { id: 'closed', status: 'closed', title: 'Settled long ago', raised: '2025-01-01' },
  ],
}

const DECISIONS = [
  '# Agreed decisions',
  '',
  '## T58 - requirement 946677 (HMI switch) - branch feature/req-946677',
  '1. a decision',
  '## Live work on the parser (user, 2026-01-05)',
  '1. a decision',
  '2. another',
  '## Windows support for the mod (user, 2026-01-02)',
  '1. done long ago',
  '## Standing',
  '1. never stale',
].join('\n')

const file = (name: string, ageMs: number, size = 10, kind: 'file' | 'dir' | 'other' = 'file') => ({ name, kind, size, mtimeMs: NOW - ageMs })

const BASE: AuditInput = {
  entries: ENTRIES,
  facts: FACTS,
  nowMs: NOW,
  queueText: JSON.stringify(QUEUE),
  pointsText: JSON.stringify(POINTS),
  decisionsText: DECISIONS,
  retired: new Set([SID_RETIRED]),
  backups: [
    file('task-queue-before-queue-task-2026-01-10.json', 0.5 * DAY),
    file('task-queue-before-queue-task-2026-01-07.json', 3 * DAY),
    file('task-queue-before-queue-task-2026-01-06.json', 4 * DAY),
    file('open-points-before-open-point-2026-01-01.json', 9 * DAY),
    file('dev-mod-before-sync-2026-01-09', 1.5 * DAY, 0, 'dir'),
  ],
  runs: [file('20261010-done.json', DAY), file('20261010-done.err', DAY), file('20261010-done.pid', DAY), file('20261010-dead.json', DAY), file('trace.log', 0), file('trace.log.1', DAY), file('cleared.jsonl', DAY), file('probe.ps1', DAY), file('20250101-old.json', 30 * DAY, 2048), file('20250101-old.err', 30 * DAY, 0)],
  reports: [file('unit-a.md', 5 * DAY), file('unit-b.md', DAY)],
  git: { branch: 'feature/x', defaultBranch: 'main', changed: [{ path: 'CLAUDE.md', mtimeMs: NOW - 3 * 3600_000 }] },
}

describe('audit findings, one fixture per kind', () => {
  const findings = auditFindings(BASE)
  const of = (kind: string) => findings.filter(one => one.kind === kind)

  test('the queue: a status not exactly queued, running or done; a running task naming no live session; a queued task waiting on a finished or retired session; a done task', () => {
    expect(of('queue-status').map(one => [one.subject, one.evidence])).toEqual([['task q-blocked "Blocked task"', 'status "blocked" is not exactly queued, running or done']])
    expect(of('running-task-no-session').map(one => one.subject)).toEqual(['task q-run-none "Running with no session"'])
    expect(of('running-task-no-session')[0]?.evidence).toBe('running, but it names no live session (by session id, its first 8 characters or its name); 1 session alive')
    expect(of('waits-for-finished').map(one => [one.subject, one.evidence])).toEqual([
      ['task q-wait-done "Waits on the clean one"', `waits_for "session ${SID_DONE.slice(0, 8)} to finish": session d0d0d0d0 "clean done" finished`],
      ['task q-wait-retired "Waits on a retired one"', `waits_for "${SID_RETIRED}": session c0c0c0c0 was retired`],
    ])
    expect(of('done-in-queue').map(one => one.subject)).toEqual(['task q-done "Finished task"'])
    expect(findings.every(one => one.action !== '')).toBe(true)
  })

  test('the registry: unacknowledged (and unharvested) sessions, a retirable one, an old kept one', () => {
    expect(of('unacknowledged').map(one => [one.subject, one.evidence])).toEqual([
      ['session e0e0e0e0 "unreported"', 'finished (chatter) 10m00s ago, not acknowledged'],
      ['session b0b0b0b0 "dead unharvested"', 'its pid 4102 is gone and the mod has not harvested its exit yet'],
    ])
    // The clean one is named by a queued task's waits_for: that counts as named, so it is not retirable.
    expect(of('retirable')).toEqual([])
    expect(of('kept-old').map(one => [one.subject, one.evidence])).toEqual([['session f0f0f0f0 "kept long"', 'marked keep, last active 7h00m ago (more than 6 hours)']])
  })

  test('stale-kept: a kept session finished more than 24 hours ago is flagged stale-kept instead of kept-old; the transcript mtime counts when it has no end', () => {
    const kept = (sid: string, extra: object) => ({ title: `kept ${sid.slice(0, 2)}`, session_id: sid, config_dir: '/c', reported: true, keep: true, outcome: { kind: 'clean', summary: 'clean: ok' }, ...extra })
    const entries = [kept(SID_DONE, { ended_at: NOWS - 25 * 3600 }), kept(SID_UNREP, { ended_at: NOWS - 23 * 3600 }), kept(SID_KEPT, {})]
    const found = auditFindings({ entries, facts: FACTS, nowMs: NOW })
    expect(found.filter(one => one.kind === 'stale-kept').map(one => [one.ref, one.evidence, one.action])).toEqual([
      ['d0d0d0d0', 'marked keep, last active 25h00m ago (more than 24 hours): stale-kept', 'resume it if the follow-up is still due; else acknowledge_workers with keep false, then retire_workers'],
      ['f0f0f0f0', 'marked keep, last active 30h00m ago (more than 24 hours): stale-kept', 'resume it if the follow-up is still due; else acknowledge_workers with keep false, then retire_workers'],
    ])
    expect(found.filter(one => one.kind === 'kept-old').map(one => one.ref)).toEqual(['e0e0e0e0'])
    expect(auditText({ entries, facts: FACTS, nowMs: NOW })).toContain('[medium] stale-kept | session d0d0d0d0 "kept d0" | marked keep, last active 25h00m ago (more than 24 hours): stale-kept')
  })

  test('the open points: an open one raised more than 7 days ago, a held one; closed and fresh ones are fine', () => {
    expect(of('open-point-old').map(one => [one.subject, one.evidence])).toEqual([['open point old "An old question"', 'raised 2026-01-01, 9 days ago']])
    expect(of('open-point-held').map(one => one.subject)).toEqual(['open point held "A held question"'])
  })

  test('git: a branch other than the default with no worker alive, tracked changes and their age; silent without git', () => {
    const noLive = auditFindings({ ...BASE, entries: ENTRIES.filter(one => one.session_id !== SID_LIVE) })
    expect(noLive.filter(one => one.kind === 'git-branch').map(one => one.evidence)).toEqual(['on branch feature/x, not the default main; 0 workers alive'])
    // A worker alive: it may be on that branch on purpose.
    expect(of('git-branch')).toEqual([])
    expect(of('git-uncommitted').map(one => one.evidence)).toEqual(['1 tracked file with changes not committed (CLAUDE.md), the oldest change 3h00m old; branch feature/x; 1 worker alive'])
    expect(auditFindings({ ...BASE, git: { changed: [] } }).filter(one => one.kind === 'git-branch').map(one => one.evidence)).toEqual(['HEAD is detached; 1 worker alive'])
    const silent = auditFindings({ ...BASE, git: undefined } as AuditInput)
    expect(silent.filter(one => one.kind.startsWith('git'))).toEqual([])
  })

  test('backups/: per kind, the files older than 2 days besides the newest; a kind of one file is fine', () => {
    expect(of('backups').map(one => [one.subject, one.evidence])).toEqual([
      ['backups of kind task-queue-before-queue-task.json', '3 files; 2 are older than 2 days besides the newest: task-queue-before-queue-task-2026-01-07.json, task-queue-before-queue-task-2026-01-06.json'],
    ])
    // A file name is redacted as a path is: dated names read whole, a token-like word goes.
    const token = ['ghp', 'CANARY0123456789abcdefABCDEF'].join('_')
    const tokenName = auditFindings({ ...BASE, backups: [file(`${token}-2026-01-09.json`, 0), file(`${token}-2026-01-01.json`, 5 * DAY)] }).filter(one => one.kind === 'backups')
    expect(tokenName.map(one => [one.subject, one.evidence])).toEqual([['backups of kind [redacted].json', '2 files; 1 is older than 2 days besides the newest: [redacted]-2026-01-01.json']])
    expect(auditText({ ...BASE, backups: [file(`${token}-2026-01-09.json`, 0)] })).not.toContain('CANARY')
    const loose = auditFindings({ ...BASE, runs: [file(`${token}.json`, DAY)] }).filter(one => one.kind === 'runs')
    expect(loose.map(one => one.evidence)).toEqual(['1 file (1 KiB) that no registry entry names, the oldest 24h00m old: [redacted].json'])
    expect(backupKind('headless-sessions-before-completion-2026-10-10.json')).toBe('headless-sessions-before-completion.json')
    expect(backupKind('license-lib.sh.orig-2026-10-10b')).toBe('license-lib.sh.orig')
    expect(backupKind('sheet-notes-1.2.8-2026-10-09.md')).toBe('sheet-notes-1.2.8.md')
  })

  test('the runs directory: the files no registry entry names, the mod\'s own files aside; reports/: every saved report', () => {
    expect(of('runs').map(one => one.evidence)).toEqual(['2 files (2 KiB) that no registry entry names, the oldest 720h00m old: 20250101-old.json, 20250101-old.err'])
    expect(of('reports').map(one => one.evidence)).toEqual(['2 saved reports: unit-a.md (120h00m old), unit-b.md (24h00m old)'])
  })

  test('agreed-decisions.md: the sections whose unit nothing names, by their branch, number or words; Standing never', () => {
    const live = { ...BASE, entries: [...ENTRIES, { title: 'Live parser work', session_id: 'x', cwd: '/w' }] }
    const stale = auditFindings(live).filter(one => one.kind === 'decisions-stale')
    expect(stale.map(one => one.evidence)).toEqual([
      '2 sections whose unit no queue task, registry entry or open point names: "T58 - requirement 946677 (HMI switch) - branch feature/req-946677" (feature/req-946677, T58, 946677), "Windows support for the mod (user, 2026-01-02)" (words windows, support)',
    ])
    expect(decisionSections(DECISIONS).map(one => [one.heading.slice(0, 12), one.lines])).toEqual([
      ['T58 - requir', 1],
      ['Live work on', 2],
      ['Windows supp', 1],
      ['Standing', 1],
    ])
  })

  test('agreed-decisions.md: the Archived sections summary that archive_decisions keeps is never a stale section', () => {
    const archived = `${DECISIONS}\n## Archived sections\n- Old unit (ids old-1 to old-3): archived 2026-10-11 to agreed-decisions-archive.md\n`
    const stale = auditFindings({ ...BASE, entries: [...ENTRIES, { title: 'Live parser work', session_id: 'x', cwd: '/w' }], decisionsText: archived }).filter(one => one.kind === 'decisions-stale')
    expect(stale.map(one => one.evidence).join()).not.toContain('Archived sections')
    expect(stale.map(one => one.action)).toEqual(['archive the sections of closed units with archive_decisions, keeping the Standing ones'])
  })

  test('a helper file that does not parse is a high finding and its checks are skipped; so is an unreadable registry', () => {
    const found = auditFindings({ entries: [], facts: FACTS, nowMs: NOW, queueText: '{', pointsText: '[]', registryError: 'registry is not JSON: x' })
    expect(found.map(one => [one.severity, one.kind, one.evidence])).toEqual([
      ['high', 'helper-file', 'registry is not JSON: x'],
      ['high', 'helper-file', 'task-queue.json does not parse'],
      ['high', 'helper-file', 'open-points.json has no points array'],
    ])
  })

  test('the order: high, then medium, then low, each kind in its place', () => {
    const order = findings.map(one => one.severity)
    expect(order).toEqual([...order].sort((a, b) => ['high', 'medium', 'low'].indexOf(a) - ['high', 'medium', 'low'].indexOf(b)))
    expect(findings[0]?.kind).toBe('queue-status')
    expect(findings.at(-1)?.kind).toBe('decisions-stale')
  })
})

describe('audit text', () => {
  test('the count, the facts, then the numbered findings; nothing changed', () => {
    const text = auditText(BASE)
    const lines = text.split('\n')
    expect(lines[0]).toBe('audit_state: 16 findings (4 high, 7 medium, 5 low); nothing was changed.')
    expect(lines[1]).toBe(
      'facts: registry 5 entries, 1 alive; queue 7 tasks; open points 3 open (1 held); backups/ 5 files in 3 kinds (task-queue-before-queue-task.json 3, open-points-before-open-point.json 1, dev-mod-before-sync 1); runs 10 files; reports/ 2 files; agreed-decisions.md 11 lines, 4 sections; git branch feature/x (default main), 1 tracked file changed.',
    )
    expect(lines[2]).toBe('1. [high] queue-status | task q-blocked "Blocked task" | status "blocked" is not exactly queued, running or done | action: queue_task update with status queued, running or done, the detail in note')
    expect(lines.length).toBe(18)
  })

  test('free text is redacted; at most MAX_FINDINGS findings, the rest counted; no findings said as such', () => {
    const tasks = Array.from({ length: MAX_FINDINGS + 3 }, (_, n) => ({ id: `t${n}`, title: n === 0 ? `key ${['ghp', 'CANARY0123456789abcdefABCDEF'].join('_')}` : `t${n}`, status: 'later' }))
    const text = auditText({ entries: [], facts: FACTS, nowMs: NOW, queueText: JSON.stringify({ tasks }) })
    expect(text).not.toContain('CANARY')
    expect(text).toContain('task t0 "key [redacted]"')
    expect(text.split('\n').at(-1)).toBe('(3 more findings not shown)')
    expect(auditText({ entries: [], facts: FACTS, nowMs: NOW }).split('\n')[0]).toBe('audit_state: no findings; nothing was changed.')
  })
})

describe('queued tasks whose wait the audit cannot check', () => {
  const FREE = 'names no registry session (by session id, its first 8 characters or its name)'
  const ACTION = 'confirm the wait still holds: when the work it waits for is finished or abandoned, set the task done or remove it with queue_task'
  const queueOf = (tasks: Record<string, unknown>[]) => JSON.stringify({ tasks })
  const freeOf = (tasks: Record<string, unknown>[], extra: Partial<AuditInput> = {}) =>
    auditFindings({ entries: ENTRIES, facts: FACTS, nowMs: NOW, queueText: queueOf(tasks), ...extra }).filter(one => one.kind === 'queued-free-wait')

  test('a queued task whose waits_for is free text naming no registry session is a medium queued-free-wait finding', () => {
    const found = auditFindings(BASE).filter(one => one.kind === 'queued-free-wait')
    expect(found).toEqual([{ severity: 'medium', kind: 'queued-free-wait', ref: 'q-wait-text', subject: 'task q-wait-text "Waits on a step"', evidence: `waits_for "mod step 2": ${FREE}`, action: ACTION }])
    const seen = freeOf([
      { id: 'q-groups', title: 'After the groups', status: 'queued', waits_for: 'mod step 3 groups T2a to T3b and the licence tools' },
      { id: 'q-steps', title: 'After the steps', status: 'queued', waits_for: 'mod steps 1 to 4 complete' },
    ])
    expect(seen.map(one => [one.ref, one.subject, one.evidence])).toEqual([
      ['q-groups', 'task q-groups "After the groups"', `waits_for "mod step 3 groups T2a to T3b and the licence tools": ${FREE}`],
      ['q-steps', 'task q-steps "After the steps"', `waits_for "mod steps 1 to 4 complete": ${FREE}`],
    ])
    expect(auditText(BASE)).toContain(`[medium] queued-free-wait | task q-wait-text "Waits on a step" | waits_for "mod step 2": ${FREE} | action: ${ACTION}`)
  })

  test('a wait that resolves to a registry session, by full id, first 8 characters or name, alive or not, is not one; nor a full session id no entry has', () => {
    const tasks = [
      { id: 'by-id', title: 'x', status: 'queued', waits_for: `the run ${SID_LIVE}` },
      { id: 'by-id8', title: 'x', status: 'queued', waits_for: `session ${SID_DONE.slice(0, 8)} to finish` },
      { id: 'by-name', title: 'x', status: 'queued', waits_for: 'after w-live-1 commits' },
      { id: 'by-dead', title: 'x', status: 'queued', waits_for: `${SID_DEAD.slice(0, 8)} harvested` },
      { id: 'unknown-id', title: 'x', status: 'queued', waits_for: SID_RETIRED },
    ]
    expect(freeOf(tasks)).toEqual([])
    // The full id no entry has stays the high waits-for-finished finding.
    const all = auditFindings({ entries: ENTRIES, facts: FACTS, nowMs: NOW, queueText: queueOf(tasks), retired: new Set([SID_RETIRED]) })
    expect(all.filter(one => one.kind === 'waits-for-finished').map(one => one.ref)).toEqual(['by-id8', 'by-dead', 'unknown-id'])
  })

  test('only a queued task with a waits_for that is not blank: running, done, an empty or missing waits_for are not one; an unreadable registry leaves the check out', () => {
    expect(freeOf([
      { id: 'run', title: 'x', status: 'running', waits_for: 'mod step 2', note: SID_LIVE },
      { id: 'done', title: 'x', status: 'done', waits_for: 'mod step 2' },
      { id: 'empty', title: 'x', status: 'queued', waits_for: '' },
      { id: 'none', title: 'x', status: 'queued' },
    ])).toEqual([])
    expect(freeOf([{ id: 'q', title: 'x', status: 'queued', waits_for: 'mod step 2' }], { entries: [], registryError: 'registry is not JSON: x' })).toEqual([])
    expect(freeOf([{ id: 'q', title: 'x', status: 'queued', waits_for: 'mod step 2' }], { entries: [] }).map(one => one.ref)).toEqual(['q'])
  })

  test('a waits_for of whitespace only (spaces, a tab, a newline, a no-break space) is no wait: no finding; a wait with text around blanks still is one', () => {
    const blanks = { spaces: '   ', tab: '\t', newline: '\n', nbsp: '\u00A0', mixed: ' \t\r\n\u00A0 ' }
    const tasks = Object.entries(blanks).map(([id, waits]) => ({ id, title: 'x', status: 'queued', waits_for: waits }))
    expect(freeOf(tasks)).toEqual([])
    expect(auditFindings({ entries: ENTRIES, facts: FACTS, nowMs: NOW, queueText: queueOf(tasks) }).filter(one => one.ref !== undefined && Object.keys(blanks).includes(one.ref))).toEqual([])
    expect(freeOf([{ id: 'padded', title: 'x', status: 'queued', waits_for: '\u00A0 mod step 2\t\n' }]).map(one => [one.ref, one.evidence])).toEqual([['padded', `waits_for "mod step 2": ${FREE}`]])
    expect(freeOf([{ id: 'plain', title: 'x', status: 'queued', waits_for: 'mod step 2' }]).map(one => one.ref)).toEqual(['plain'])
  })

  test('a licence headroom wait (a percentage or the word headroom) is never one while it has no reset time or its reset time is ahead; one whose reset time has passed is', () => {
    const ahead = new Date(NOW + 3 * 3600_000).toISOString()
    const behind = new Date(NOW - 600_000).toISOString()
    expect(freeOf([
      { id: 'pct', title: 'x', status: 'queued', waits_for: 'licence headroom 40%' },
      { id: 'pct-only', title: 'x', status: 'queued', waits_for: 'a licence with 40 % room' },
      { id: 'word', title: 'x', status: 'queued', waits_for: 'Headroom on any licence' },
      { id: 'ahead', title: 'x', status: 'queued', waits_for: `headroom 40%, reset ${ahead}` },
      { id: 'ahead-offset', title: 'x', status: 'queued', waits_for: 'headroom 40% at 2026-01-10 14:30+0100' },
      { id: 'one-ahead', title: 'x', status: 'queued', waits_for: `40% on main (reset ${behind}) or tae (reset ${ahead})` },
    ])).toEqual([])
    const passed = freeOf([{ id: 'behind', title: 'Relaunch', status: 'queued', waits_for: `licence headroom 40%, reset ${behind}` }])
    expect(passed.map(one => [one.severity, one.ref, one.evidence, one.action])).toEqual([['medium', 'behind', `waits_for "licence headroom 40%, reset ${behind}": a licence headroom wait whose reset time ${behind} has passed`, ACTION]])
    expect(licenceWait('mod step 2', NOW)).toEqual({ state: 'none' })
    expect(licenceWait('headroom 40%', NOW)).toEqual({ state: 'open' })
    expect(licenceWait('headroom 40% until 2026-01-10T11:00Z', NOW)).toEqual({ state: 'passed', reset: '2026-01-10T11:00Z' })
    expect(licenceWait('headroom 40% until 2026-01-10T13:00+01:00', NOW)).toEqual({ state: 'passed', reset: '2026-01-10T13:00+01:00' })
    expect(licenceWait('headroom 40% until 2026-01-10T13:00-01:00', NOW)).toEqual({ state: 'open' })
  })

  test('the evidence is redacted and cut to 120 characters; the finding comes after done-in-queue among the medium ones', () => {
    const canary = ['ghp', `CANARY${Date.now().toString(36)}0123456789abcdefABCDEF`].join('_')
    const found = freeOf([{ id: 'q-secret', title: 'x', status: 'queued', waits_for: `the push with ${canary} done` }])
    expect(found.map(one => one.evidence)).toEqual([`waits_for "the push with [redacted] done": ${FREE}`])
    const text = auditText({ entries: ENTRIES, facts: FACTS, nowMs: NOW, queueText: queueOf([{ id: 'q-secret', title: 'x', status: 'queued', waits_for: `the push with ${canary} done` }]) })
    expect(text).not.toContain('CANARY')
    expect(text).not.toContain(canary.slice(4))
    const long = freeOf([{ id: 'q-long', title: 'x', status: 'queued', waits_for: `${'word '.repeat(60)}end` }])[0]?.evidence ?? ''
    const quoted = long.slice('waits_for "'.length, long.indexOf('": '))
    expect(quoted.length).toBe(120)
    expect(quoted.endsWith('\u2026')).toBe(true)
    const kinds = auditFindings(BASE).map(one => one.kind)
    expect(kinds.indexOf('queued-free-wait')).toBe(kinds.indexOf('done-in-queue') + 1)
    expect(kinds.slice(0, kinds.indexOf('queued-free-wait')).filter(kind => kind === 'waits-for-finished').length).toBe(2)
  })

  test('at most MAX_FINDINGS of them are shown, the rest counted', () => {
    const tasks = Array.from({ length: MAX_FINDINGS + 5 }, (_, n) => ({ id: `f${n}`, title: `free ${n}`, status: 'queued', waits_for: `step ${n} of the plan` }))
    const lines = auditText({ entries: [], facts: FACTS, nowMs: NOW, queueText: queueOf(tasks) }).split('\n')
    expect(lines[0]).toBe(`audit_state: ${MAX_FINDINGS + 5} findings (0 high, ${MAX_FINDINGS + 5} medium, 0 low); nothing was changed.`)
    expect(lines.filter(line => line.includes('] queued-free-wait | ')).length).toBe(MAX_FINDINGS)
    expect(lines.at(-1)).toBe('(5 more findings not shown)')
  })
})

// ---------------------------------------------------------------- the orchestrator's CLAUDE.md

/** A CLAUDE.md of exactly `lines` lines and `bytes` UTF-8 bytes, ending with a line break, its first line `head`. */
function sizedText(lines: number, bytes: number, head = ORCHESTRATOR_HEADING): string {
  const rows = [head, ...Array<string>(lines - 1).fill('x')]
  const pad = bytes - utf8Bytes(`${rows.join('\n')}\n`)
  if (pad < 0) throw new Error('too many lines for the bytes')
  rows[rows.length - 1] += 'y'.repeat(pad)
  return `${rows.join('\n')}\n`
}

describe('the orchestrator CLAUDE.md: heading and budget', () => {
  const kinds = (text: string | null) => instructionsFindings(text).map(one => `${one.severity} ${one.kind}`)

  test('the counts: lines as wc -l gives them, bytes in UTF-8', () => {
    expect([lineCount(''), lineCount('a'), lineCount('a\n'), lineCount('a\nb'), lineCount('a\nb\n')]).toEqual([0, 1, 1, 2, 2])
    expect(utf8Bytes('a\u00e9\u2014\u{1F600}')).toBe(10)
    const text = sizedText(INSTRUCTIONS_MAX_LINES, INSTRUCTIONS_MAX_BYTES)
    expect([lineCount(text), utf8Bytes(text)]).toEqual([INSTRUCTIONS_MAX_LINES, INSTRUCTIONS_MAX_BYTES])
  })

  test('at the budget and below it: no finding', () => {
    expect(kinds(sizedText(INSTRUCTIONS_MAX_LINES, INSTRUCTIONS_MAX_BYTES))).toEqual([])
    expect(kinds(sizedText(INSTRUCTIONS_MAX_LINES - 1, INSTRUCTIONS_MAX_BYTES - 1))).toEqual([])
    expect(kinds(`${ORCHESTRATOR_HEADING}\n`)).toEqual([])
  })

  test('above the line budget, the byte budget or both: one medium instructions-size finding naming each', () => {
    const lines = instructionsFindings(sizedText(INSTRUCTIONS_MAX_LINES + 1, INSTRUCTIONS_MAX_BYTES))
    expect(lines.map(one => `${one.severity} ${one.kind}`)).toEqual(['medium instructions-size'])
    expect(lines[0]?.evidence).toBe(`over its budget: ${INSTRUCTIONS_MAX_LINES + 1} lines (budget ${INSTRUCTIONS_MAX_LINES})`)
    const bytes = instructionsFindings(sizedText(INSTRUCTIONS_MAX_LINES, INSTRUCTIONS_MAX_BYTES + 1))
    expect(bytes[0]?.evidence).toBe(`over its budget: ${INSTRUCTIONS_MAX_BYTES + 1} bytes (budget ${INSTRUCTIONS_MAX_BYTES})`)
    // Multibyte characters count by their UTF-8 bytes: the same characters over the byte budget, under it as UTF-16 units.
    const wide = `${ORCHESTRATOR_HEADING}\n${'\u2014'.repeat(Math.ceil(INSTRUCTIONS_MAX_BYTES / 3))}\n`
    expect(wide.length).toBeLessThan(INSTRUCTIONS_MAX_BYTES)
    expect(kinds(wide)).toEqual(['medium instructions-size'])
    const both = instructionsFindings(sizedText(INSTRUCTIONS_MAX_LINES + 10, INSTRUCTIONS_MAX_BYTES + 10))
    expect(both).toHaveLength(1)
    expect(both[0]?.evidence).toBe(`over its budget: ${INSTRUCTIONS_MAX_LINES + 10} lines (budget ${INSTRUCTIONS_MAX_LINES}), ${INSTRUCTIONS_MAX_BYTES + 10} bytes (budget ${INSTRUCTIONS_MAX_BYTES})`)
  })

  test('a first line other than the heading is a high instructions-heading finding; a size finding comes as well when it is over', () => {
    expect(kinds('# Role: Worker\nrest\n')).toEqual(['high instructions-heading'])
    expect(kinds(`\n${ORCHESTRATOR_HEADING}\n`)).toEqual(['high instructions-heading'])
    expect(kinds('')).toEqual(['high instructions-heading'])
    expect(instructionsFindings('# Role: Worker\n')[0]?.evidence).toBe(`the first line is "# Role: Worker", not "${ORCHESTRATOR_HEADING}"`)
    expect(kinds(sizedText(INSTRUCTIONS_MAX_LINES + 1, INSTRUCTIONS_MAX_BYTES, '# Notes'))).toEqual(['high instructions-heading', 'medium instructions-size'])
  })

  test('a missing file is a high instructions-heading finding', () => {
    const found = instructionsFindings(null)
    expect(found.map(one => `${one.severity} ${one.kind}`)).toEqual(['high instructions-heading'])
    expect(found[0]?.evidence).toBe('missing or unreadable')
  })

  test('with the orchestratorDir option set the heading turns nothing on: no heading finding, the size still checked', () => {
    expect(instructionsFindings(null, false)).toEqual([])
    expect(instructionsFindings('# Role: Worker\n', false)).toEqual([])
    expect(instructionsFindings(sizedText(INSTRUCTIONS_MAX_LINES + 1, INSTRUCTIONS_MAX_BYTES, '# Notes'), false).map(one => `${one.severity} ${one.kind}`)).toEqual(['medium instructions-size'])
  })

  test('in the audit: checked only when given, placed after helper-file, and told in the facts line', () => {
    const base = { entries: [], facts: FACTS, nowMs: NOW }
    expect(auditFindings(base).filter(one => one.kind.startsWith('instructions-'))).toEqual([])
    expect(auditText(base).split('\n')[1]).not.toContain('CLAUDE.md')
    const order = auditFindings({ ...base, queueText: '{', instructionsText: sizedText(INSTRUCTIONS_MAX_LINES + 1, 100 * INSTRUCTIONS_MAX_LINES, 'x') }).map(one => one.kind)
    expect(order.slice(0, 3)).toEqual(['helper-file', 'instructions-heading', 'instructions-size'])
    const text = auditText({ ...base, instructionsText: sizedText(10, 400) })
    expect(text.split('\n')[1]).toContain(`CLAUDE.md 10 lines, 400 bytes (budget ${INSTRUCTIONS_MAX_LINES} lines, ${INSTRUCTIONS_MAX_BYTES} bytes)`)
    expect(auditText({ ...base, instructionsText: null }).split('\n')[1]).toContain('CLAUDE.md missing')
  })
})

// ---------------------------------------------------------------- through the plugin

const HOME = '/m/home'
const ORCH = '/m/orch'
const RUNS = `${HOME}/.claude/session-control/runs`
const REG = `${HOME}/.claude/headless-sessions.json`
// The orchestrator's record is off: these tests pin what audit_state itself runs and writes, and the record holds a line of the call.
const OPTIONS = { orchestratorDir: ORCH, registryPath: '~/.claude/headless-sessions.json', completionWrites: false, unitRecord: false }

type Git = 'repo' | 'missing' | 'not-a-repo'

function world(on: On, git: Git, claudeMd: string | null = '# Role: Session Orchestrator\n') {
  const files = new Map<string, string>([
    [REG, JSON.stringify([{ title: 'clean done', session_id: SID_DONE, config_dir: '/c', reported: true, outcome: { kind: 'clean', summary: 'clean: ok' }, result_file: `${RUNS}/a.json` }])],
    ...(claudeMd === null ? [] : [[`${ORCH}/CLAUDE.md`, claudeMd] as [string, string]]),
    [`${ORCH}/open-points.json`, JSON.stringify({ points: [] })],
    [`${ORCH}/task-queue.json`, JSON.stringify({ tasks: [{ id: 'stale', status: 'pending', title: 'Stale entry' }, { id: 'fine', status: 'queued', title: 'Fine entry' }] })],
    [`${ORCH}/agreed-decisions.md`, '# Agreed decisions\n'],
    [`${ORCH}/open-points-archive.md`, '# Open points archive\n'],
    [`${RUNS}/cleared.jsonl`, `${JSON.stringify({ session_id: SID_RETIRED })}\n`],
    [`${ORCH}/README.md`, 'x'],
  ])
  const dirs: Record<string, { name: string; kind: 'file' | 'dir' | 'other'; size: number; mtimeMs: number; isLink: boolean }[]> = {
    [`${ORCH}/backups`]: [{ name: 'task-queue-before-queue-task-2026-09-17.json', kind: 'file', size: 5, mtimeMs: NOW_MS - 4 * DAY, isLink: false }, { name: 'task-queue-before-queue-task-2026-09-21.json', kind: 'file', size: 5, mtimeMs: NOW_MS, isLink: false }],
    [RUNS]: [{ name: 'a.json', kind: 'file', size: 9, mtimeMs: NOW_MS, isLink: false }, { name: 'loose.json', kind: 'file', size: 9, mtimeMs: NOW_MS - DAY, isLink: false }],
  }
  const w = { writes: [] as string[], runs: [] as string[][], files }
  const ok = (stdout = '', exitCode = 0) => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
  mock.clock(on, { now: NOW_MS })
  machineBase(on, { HOME })
  on('ui.toast', () => ({ value: undefined }))
  on('fs.read', ($, e) => {
    const text = files.get(worldPath(e.path))
    if (text === undefined) throw new Error(`ENOENT ${worldPath(e.path)}`)
    return { value: text }
  })
  on('fs.write', ($, e) => {
    w.writes.push(worldPath(e.path))
    files.set(worldPath(e.path), e.text)
    return { value: undefined }
  })
  on('fs.exists', ($, e) => ({ value: files.has(worldPath(e.path)) || worldPath(e.path) in dirs }))
  on('fs.stat', ($, e) => {
    if (worldPath(e.path) === `${ORCH}/README.md`) return { value: { kind: 'file', size: 1, mtimeMs: NOW_MS - 2 * 3600_000, isLink: false } }
    throw new Error(`ENOENT ${worldPath(e.path)}`)
  })
  on('fs.list', ($, e) => {
    const list = dirs[String(worldPath(e.path))]
    if (list === undefined) throw new Error(`ENOENT ${worldPath(e.path)}`)
    return { value: list }
  })
  on('process.run', ($, e) => {
    const argv = e.argv.map(String)
    w.runs.push(argv)
    // Node and the helper over the files; its probe finds no process.
    const node = nodeAnswer(argv, e.init?.stdin, files, path => path)
    if (node !== undefined) return { value: node }
    if (argv[0] === 'mkdir') return ok()
    if (argv[0] === 'git') {
      if (git === 'missing') throw new Error('spawn git ENOENT')
      const args = argv.slice(4).join(' ')
      if (args === 'rev-parse --is-inside-work-tree') return git === 'repo' ? ok('true\n') : ok('', 128)
      if (args === 'symbolic-ref --short -q HEAD') return ok('feature/old\n')
      if (args === 'symbolic-ref --short -q refs/remotes/origin/HEAD') return ok('origin/main\n')
      if (args === 'status --porcelain=v1 -z --untracked-files=no') return ok(' M README.md\0R  new.md\0old.md\0')
      if (args === 'rev-parse --show-toplevel') return ok(`${ORCH}\n`)
    }
    throw new Error(`unexpected command ${argv.join(' ')}`)
  })
  return w
}

describe('audit_state through the plugin', () => {
  test('the findings of the seeded files, git read with read commands only, nothing written', { options: OPTIONS }, async ($, on) => {
    const w = world(on, 'repo')
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true })
    const writes = w.writes.length
    const runs = w.runs.length
    const out = (await $.tool.call({ tool: 'mcp__session-control__audit_state' } as never)) as { result?: unknown }
    const text = String(out.result)
    expect(w.writes.slice(writes)).toEqual([])
    const ran = w.runs.slice(runs)
    expect(ran.filter(argv => argv[0] !== 'git').map(argv => `${argv[0]} ${argv[2]}`)).toEqual(['node probe'])
    // Every git command carries --no-optional-locks (no index refresh) and is a read.
    const gits = ran.filter(argv => argv[0] === 'git')
    expect(gits.map(argv => argv.slice(1, 4).join(' '))).toEqual(Array(5).fill(`--no-optional-locks -C ${ORCH}`))
    expect(gits.map(argv => argv.slice(4).join(' '))).toEqual([
      'rev-parse --is-inside-work-tree',
      'symbolic-ref --short -q HEAD',
      'symbolic-ref --short -q refs/remotes/origin/HEAD',
      'status --porcelain=v1 -z --untracked-files=no',
      'rev-parse --show-toplevel',
    ])
    const lines = text.split('\n')
    expect(lines[0]).toBe('audit_state: 6 findings (1 high, 3 medium, 2 low); nothing was changed.')
    expect(text).toContain('[high] queue-status | task stale "Stale entry" | status "pending" is not exactly queued, running or done')
    expect(text).not.toContain('task fine')
    expect(text).toContain(`[medium] retirable | session ${SID_DONE.slice(0, 8)} "clean done"`)
    expect(text).toContain('[medium] git-uncommitted | the orchestrator directory | 2 tracked files with changes not committed (README.md, new.md), the oldest change 2h00m old; branch feature/old; 0 workers alive')
    expect(text).toContain('[medium] git-branch | the orchestrator directory | on branch feature/old, not the default main; 0 workers alive')
    expect(text).toContain('[low] backups | backups of kind task-queue-before-queue-task.json | 2 files; 1 is older than 2 days besides the newest: task-queue-before-queue-task-2026-09-17.json')
    expect(text).toContain('[low] runs | the runs directory | 1 file (1 KiB) that no registry entry names, the oldest 24h00m old: loose.json')
    expect(lines[1]).toContain('reports/ missing')
  })

  test('the orchestrator CLAUDE.md missing through the plugin, turned on by its heading: a high finding and the facts line says so', { options: { ...OPTIONS, orchestratorDir: '' } }, async ($, on) => {
    const w = world(on, 'missing')
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true })
    w.files.delete(`${ORCH}/CLAUDE.md`)
    const missing = String(((await $.tool.call({ tool: 'mcp__session-control__audit_state' } as never)) as { result?: unknown }).result)
    expect(missing).toContain('[high] instructions-heading | CLAUDE.md of the orchestrator directory | missing or unreadable | action: restore it')
    expect(missing).toContain('without it the mod stays off in a new session')
    expect(missing.split('\n')[1]).toContain('CLAUDE.md missing')
  })

  test('the orchestrator CLAUDE.md missing or without the heading through the plugin, the orchestratorDir option set: no heading finding', { options: OPTIONS }, async ($, on) => {
    const call = async () => String(((await $.tool.call({ tool: 'mcp__session-control__audit_state' } as never)) as { result?: unknown }).result)
    const w = world(on, 'missing', null)
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true })
    const missing = await call()
    expect(missing).not.toContain('instructions-heading')
    expect(missing).not.toContain('stays off')
    expect(missing.split('\n')[1]).toContain('CLAUDE.md missing')
    w.files.set(`${ORCH}/CLAUDE.md`, '# Notes\n')
    expect(await call()).not.toContain('instructions-heading')
  })

  test('the orchestrator CLAUDE.md over its line budget through the plugin', { options: OPTIONS }, async ($, on) => {
    world(on, 'missing', sizedText(INSTRUCTIONS_MAX_LINES + 1, INSTRUCTIONS_MAX_BYTES))
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true })
    const text = String(((await $.tool.call({ tool: 'mcp__session-control__audit_state' } as never)) as { result?: unknown }).result)
    expect(text).toContain(`[medium] instructions-size | CLAUDE.md of the orchestrator directory | over its budget: ${INSTRUCTIONS_MAX_LINES + 1} lines (budget ${INSTRUCTIONS_MAX_LINES})`)
    expect(text).not.toContain('instructions-heading')
  })

  test('git missing: no git finding and no error, the rest as before', { options: OPTIONS }, async ($, on) => {
    const w = world(on, 'missing')
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true })
    const out = (await $.tool.call({ tool: 'mcp__session-control__audit_state' } as never)) as { result?: unknown }
    const text = String(out.result)
    expect(text).not.toContain('git-')
    expect(text.split('\n')[1]).toContain('git not checked (no git, or not a repository)')
    expect(text).toContain('[high] queue-status')
    expect(w.writes).toEqual([])
  })

  test('the directory no repository: git asked once, then silent', { options: OPTIONS }, async ($, on) => {
    const w = world(on, 'not-a-repo')
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true })
    const runs = w.runs.length
    const out = (await $.tool.call({ tool: 'mcp__session-control__audit_state' } as never)) as { result?: unknown }
    expect(String(out.result)).not.toContain('git-')
    expect(w.runs.slice(runs).filter(argv => argv[0] === 'git').map(argv => argv.slice(4).join(' '))).toEqual(['rev-parse --is-inside-work-tree'])
  })
})
