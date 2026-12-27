// launch_worker inside a running devcontainer (devcontainer_workspace and devcontainer_config): the pure parts first
// (the launch command, the refusals, the probe's N line, the entry), then the plugin on the simulated machine
// (mock-world.ts), where a `devcontainer exec` launch starts a process of the container as the host sees it: under a
// host pid, its pid inside on its NSpid line, no cwd and no environment to read, its sessions file named by the pid
// inside in the config directory the container mounts. The probe itself and the stop's `docker exec` are tested on the
// real helper in helper.test.mjs.

import { describe, expect, test } from 'claude-code/testing'

import {
  buildLaunchArgv,
  containerIdOf,
  containerProbeDirs,
  containerPsArgv,
  devcontainerRefusal,
  devcontainerTimeoutSec,
  devcontainerUpText,
  entryDevcontainer,
  entrySessionsPid,
  fillFromEntry,
  isPidAlive,
  launchArgsOf,
  mergeCompletion,
  newRegistryEntry,
  parseProcFacts,
  registerEntry,
  registerFinished,
  rowStatus,
  sessionsPid,
} from '../hooks/core'
import type { LaunchArgs } from '../hooks/core'
import { containerless, noContainerText } from '../hooks/host-shared'
import { abortCheck, stopProofText } from '../hooks/stop'
import type { SessionEntry } from '../types'
import { NOW_MS } from './fixtures'
import { HOME, OPTIONS, REGISTRY, RUNS, devcontainerKey, mockWorld, shellWords } from './mock-world'
import type { World } from './mock-world'
import { poll, seedOrch, startOrch } from './notice-kit'

const WORKSPACE = '/w/work'
const CONFIG = '/w/work/.devcontainer/devcontainer.json'
const DEVCONTAINER = { workspace: WORKSPACE, config: CONFIG }
const PATHS = { devcontainer_workspace: WORKSPACE, devcontainer_config: CONFIG }
const SID = 'c0c0c0c0-1111-4222-8333-444444444444'

// ---------------------------------------------------------------- the launch command

describe('the launch command of a devcontainer launch', () => {
  const args: LaunchArgs = { dir: '/w/work/app', prompt_file: '/w/runs/work.prompt.md', model: 'opus', effort: 'high', title: 'T', ...PATHS }
  const INNER =
    "cd '/w/work/app' && CLAUDE_CODE_EFFORT_LEVEL='high' exec timeout --signal=TERM --kill-after=30s 10740s " +
    `claude -p --model 'opus' -n 'work' --settings '{"crossSessionInbound":"accept"}' --dangerously-skip-permissions --output-format json`

  test('a fresh launch: devcontainer exec with the two paths, the worker line as one quoted argument, the prompt on stdin, result and errors to the host files', () => {
    const argv = buildLaunchArgv(args, { name: 'work', configDir: '/w/lic/b' }, '/w/runs/r.json', '/w/runs/r.err')
    expect(argv.slice(0, 2)).toEqual(['sh', '-c'])
    expect(argv[2]).toBe(
      "cd '/w/work/app' && devcontainer exec --workspace-folder '/w/work' --config '/w/work/.devcontainer/devcontainer.json' " +
        "sh -c 'cd '\\''/w/work/app'\\'' && CLAUDE_CODE_EFFORT_LEVEL='\\''high'\\'' exec timeout --signal=TERM --kill-after=30s 10740s " +
        "claude -p --model '\\''opus'\\'' -n '\\''work'\\'' --settings '\\''{\"crossSessionInbound\":\"accept\"}'\\'' --dangerously-skip-permissions --output-format json' " +
        "< '/w/runs/work.prompt.md' > '/w/runs/r.json' 2> '/w/runs/r.err'",
    )
    // As a shell reads it: the inner line is one word, and it is the worker line.
    expect(shellWords(argv[2] ?? '')).toEqual(['cd', '/w/work/app', '&&', 'devcontainer', 'exec', '--workspace-folder', WORKSPACE, '--config', CONFIG, 'sh', '-c', INNER, '<', '/w/runs/work.prompt.md', '>', '/w/runs/r.json', '2>', '/w/runs/r.err'])
    // No config dir variable inside (the container has its own), whatever the verdict says of it; no prompt as an argument.
    for (const verdict of [{ name: 'work', configDir: '/w/lic/b' }, { name: 'work', configDir: '/w/lic/b', isConfigInherited: true }]) {
      const script = buildLaunchArgv(args, verdict, '/w/runs/r.json', '/w/runs/r.err')[2] ?? ''
      expect(script.includes('CLAUDE_CONFIG_DIR')).toBe(false)
      expect(script.includes('$(cat')).toBe(false)
      expect(script.includes('/w/lic/b')).toBe(false)
    }
  })

  test('a resume: the same line with --resume before the name', () => {
    const script = buildLaunchArgv(args, { name: 'work', configDir: '/w/lic/b', resumeSid: SID }, '/w/runs/r.json', '/w/runs/r.err')[2] ?? ''
    const words = shellWords(script)
    expect(words[11]).toBe(INNER.replace(" -n 'work'", ` --resume '${SID}' -n 'work'`))
    expect([...words.slice(0, 11), ...words.slice(12)]).toEqual(['cd', '/w/work/app', '&&', 'devcontainer', 'exec', '--workspace-folder', WORKSPACE, '--config', CONFIG, 'sh', '-c', '<', '/w/runs/work.prompt.md', '>', '/w/runs/r.json', '2>', '/w/runs/r.err'])
  })

  test('a quote in a path or a name stays inside its argument, at both levels', () => {
    const odd = { ...args, dir: "/w/work/it's", devcontainer_workspace: "/w/wo'rk", title: 'T' }
    const words = shellWords(buildLaunchArgv(odd, { name: 'work', configDir: '/w/lic/b' }, "/w/runs/r'.json")[2] ?? '')
    expect(words.slice(0, 11)).toEqual(['cd', "/w/work/it's", '&&', 'devcontainer', 'exec', '--workspace-folder', "/w/wo'rk", '--config', CONFIG, 'sh', '-c'])
    expect(shellWords(words[11] ?? '').slice(0, 2)).toEqual(['cd', "/w/work/it's"])
    expect(words.slice(12)).toEqual(['<', '/w/runs/work.prompt.md', '>', "/w/runs/r'.json"])
  })

  test('the timeout inside: the time limit of the launch less 60 s, at least 240 s', () => {
    expect(devcontainerTimeoutSec(args)).toBe(180 * 60 - 60)
    expect(devcontainerTimeoutSec({ ...args, timeout_minutes: 600 })).toBe(600 * 60 - 60)
    expect(devcontainerTimeoutSec({ ...args, timeout_minutes: 10 })).toBe(540)
    expect(devcontainerTimeoutSec({ ...args, timeout_minutes: 5 })).toBe(240)
    expect(buildLaunchArgv({ ...args, timeout_minutes: 5 }, { name: 'work', configDir: '/w/lic/b' }, '/w/runs/r.json')[2]).toContain(' --kill-after=30s 240s claude -p ')
  })

  test('a launch without the two paths is the host line, byte for byte as it was', () => {
    const { devcontainer_workspace: _workspace, devcontainer_config: _config, ...host } = args
    expect(buildLaunchArgv(host, { name: 'work', configDir: '/w/lic/b' }, '/w/runs/r.json', '/w/runs/r.err')[2]).toBe(
      "cd '/w/work/app' && CLAUDE_CONFIG_DIR='/w/lic/b' CLAUDE_CODE_EFFORT_LEVEL='high' claude -p --model 'opus' -n 'work' " +
        `--settings '{"crossSessionInbound":"accept"}' --dangerously-skip-permissions --output-format json -- "$(cat '/w/runs/work.prompt.md')" > '/w/runs/r.json' 2> '/w/runs/r.err'`,
    )
    // One path alone never reaches the command: the launch refuses it first (devcontainerRefusal).
    expect(buildLaunchArgv({ ...host, devcontainer_workspace: WORKSPACE }, { name: 'work', configDir: '/w/lic/b' }, '/w/runs/r.json')[2]?.includes('devcontainer exec')).toBe(false)
  })

  test('the two paths pass from the call to the launch arguments, and a resume takes them from its entry', () => {
    expect(launchArgsOf({ dir: '/w/work', model: 'opus', effort: 'high', title: 'T', prompt: 'x', config_dir: 'b', ...PATHS }, '/w/runs/p.md')).toMatchObject({ dir: '/w/work', prompt_file: '/w/runs/p.md', ...PATHS })
    const entry: SessionEntry = { session_id: SID, cwd: '/w/work/app', model: 'opus', effort: 'high', title: 'T', config_dir: '/w/lic/b', devcontainer: DEVCONTAINER }
    expect(fillFromEntry({ resume_sid: SID, prompt: 'go on' }, [entry])).toMatchObject({ dir: '/w/work/app', model: 'opus', ...PATHS })
    // Paths given stay as given (the refusal judges them); an entry of a host worker fills none.
    expect(fillFromEntry({ resume_sid: SID, devcontainer_workspace: '/w/other' }, [entry])).toMatchObject({ devcontainer_workspace: '/w/other' })
    expect(fillFromEntry({ resume_sid: SID, devcontainer_workspace: '/w/other' }, [entry]).devcontainer_config).toBeUndefined()
    const { devcontainer: _container, ...hostEntry } = entry
    expect(fillFromEntry({ resume_sid: SID }, [hostEntry]).devcontainer_workspace).toBeUndefined()
    expect(entryDevcontainer(entry)).toEqual(DEVCONTAINER)
    for (const broken of [{ workspace: WORKSPACE }, { workspace: '', config: CONFIG }, 'x', null, [WORKSPACE, CONFIG]]) expect(entryDevcontainer({ ...entry, devcontainer: broken as never })).toBeUndefined()
  })
})

// ---------------------------------------------------------------- the refusals before anything runs

describe('devcontainerRefusal', () => {
  const fresh = { dir: '/w/work/app', model: 'opus', effort: 'high', title: 'T', prompt: 'x', config_dir: 'b', ...PATHS }
  const END = '; nothing was launched'

  test('none given: nothing to refuse; both given, absolute, the dir inside, a licence named: passes', () => {
    const { devcontainer_workspace: _workspace, devcontainer_config: _config, ...host } = fresh
    expect(devcontainerRefusal(host, undefined, false)).toBeUndefined()
    expect(devcontainerRefusal(host, undefined, true)).toBeUndefined()
    expect(devcontainerRefusal(fresh, undefined, false)).toBeUndefined()
    expect(devcontainerRefusal({ ...fresh, dir: WORKSPACE }, undefined, false)).toBeUndefined()
    expect(devcontainerRefusal({ ...fresh, dir: '/w/work/', devcontainer_workspace: '/w/work//' }, undefined, false)).toBeUndefined()
  })

  test('one of the two alone', () => {
    const { devcontainer_config: _config, ...onlyWorkspace } = fresh
    const { devcontainer_workspace: _workspace, ...onlyConfig } = fresh
    expect(devcontainerRefusal(onlyWorkspace, undefined, false)).toBe(`refused: devcontainer_workspace and devcontainer_config are given together or not at all; devcontainer_config is missing${END}`)
    expect(devcontainerRefusal(onlyConfig, undefined, false)).toBe(`refused: devcontainer_workspace and devcontainer_config are given together or not at all; devcontainer_workspace is missing${END}`)
  })

  test('a path that is not absolute', () => {
    expect(devcontainerRefusal({ ...fresh, devcontainer_workspace: 'work' }, undefined, false)).toBe(`refused: devcontainer_workspace must be an absolute path on this host${END}`)
    expect(devcontainerRefusal({ ...fresh, devcontainer_workspace: '~/work' }, undefined, false)).toBe(`refused: devcontainer_workspace must be an absolute path on this host${END}`)
    expect(devcontainerRefusal({ ...fresh, devcontainer_config: '.devcontainer/devcontainer.json' }, undefined, false)).toBe(`refused: devcontainer_config must be an absolute path on this host${END}`)
    expect(devcontainerRefusal({ ...fresh, devcontainer_config: '/w/work/a\nb.json' }, undefined, false)).toBe(`refused: devcontainer_config must be an absolute path on this host${END}`)
  })

  test('a dir that is not the workspace or under it', () => {
    for (const dir of ['/w/elsewhere', '/w', '/w/work2', '/w/work/../elsewhere', '/']) {
      expect(devcontainerRefusal({ ...fresh, dir }, undefined, false)).toBe(
        `refused: dir ${dir} is not the devcontainer workspace ${WORKSPACE} or a folder under it: the container mounts the workspace at the same path, and the worker's dir must be there inside${END}`,
      )
    }
  })

  test('a fresh launch without config_dir; a resume needs none', () => {
    const { config_dir: _dir, ...noLicence } = fresh
    expect(devcontainerRefusal(noLicence, undefined, false)).toBe(
      `refused: a launch inside a devcontainer needs config_dir, the host licence directory the container mounts as its own config directory (list_licences names the licences); the licence picker is not run for it${END}`,
    )
    const entry: SessionEntry = { session_id: SID, cwd: '/w/work/app', config_dir: '/w/lic/b', devcontainer: DEVCONTAINER }
    expect(devcontainerRefusal({ ...noLicence, resume_sid: SID }, entry, false)).toBeUndefined()
  })

  test('a resume in another devcontainer than its entry records', () => {
    const entry: SessionEntry = { session_id: SID, cwd: '/w/work/app', config_dir: '/w/lic/b', devcontainer: DEVCONTAINER }
    const refusal = `refused: a resume runs in its entry's own devcontainer (workspace ${WORKSPACE}, config ${CONFIG}), not another one: leave devcontainer_workspace and devcontainer_config out${END}`
    expect(devcontainerRefusal({ ...fresh, resume_sid: SID, devcontainer_config: '/w/work/.devcontainer/other.json' }, entry, false)).toBe(refusal)
    expect(devcontainerRefusal({ ...fresh, resume_sid: SID, dir: '/w/other/app', devcontainer_workspace: '/w/other' }, entry, false)).toBe(refusal)
    // The same two paths, written another way, are the same devcontainer.
    expect(devcontainerRefusal({ ...fresh, resume_sid: SID, devcontainer_workspace: '/w//work/' }, entry, false)).toBeUndefined()
  })

  test('on Windows the two parameters are refused, one alone too', () => {
    const refusal = `refused: devcontainer_workspace and devcontainer_config start a worker inside a devcontainer on a Linux host only; on Windows a worker runs on the host: leave both out${END}`
    expect(devcontainerRefusal(fresh, undefined, true)).toBe(refusal)
    expect(devcontainerRefusal({ dir: 'C:/w/work', devcontainer_config: 'C:/w/work/.devcontainer/devcontainer.json' }, undefined, true)).toBe(refusal)
  })
})

describe('the running container', () => {
  test('docker ps is asked for the id alone, by the two labels devcontainer up sets', () => {
    expect(containerPsArgv(DEVCONTAINER)).toEqual(['docker', 'ps', '-q', '--filter', `label=devcontainer.local_folder=${WORKSPACE}`, '--filter', `label=devcontainer.config_file=${CONFIG}`])
  })

  test('its answer: the first id, or none', () => {
    expect(containerIdOf('0123456789ab\n')).toBe('0123456789ab')
    expect(containerIdOf('\n  0123456789ab  \nfedcba987654\n')).toBe('0123456789ab')
    expect(containerIdOf('a'.repeat(64))).toBe('a'.repeat(64))
    for (const none of ['', '\n', 'Cannot connect to the Docker daemon', '0123456789a', 'a'.repeat(65), '0123456789ab; reboot', '0123456789AB']) expect(containerIdOf(none)).toBeUndefined()
  })

  test('the text that names what was looked for and the command that starts it', () => {
    expect(devcontainerUpText({ workspace: "/w/my work's", config: CONFIG })).toBe(`devcontainer up --workspace-folder '/w/my work'\\''s' --config '${CONFIG}'`)
    expect(noContainerText(DEVCONTAINER)).toBe(`no running container was found for the devcontainer (workspace ${WORKSPACE}, config ${CONFIG}); start it with: devcontainer up --workspace-folder '${WORKSPACE}' --config '${CONFIG}'`)
    expect(noContainerText(DEVCONTAINER, 'docker ps failed (exit 1)')).toContain(`config ${CONFIG}): docker ps failed (exit 1); start it with: devcontainer up `)
  })
})

// ---------------------------------------------------------------- the probe's N line and the entry

describe('a process inside a container among the probe facts', () => {
  const OUT = [
    'P\t7001\tclaude\t3\t/w/work\t/w/lic/b\tclaude -p --model opus -n work --output-format json',
    'N\t7001\t23',
    'P\t7002\tclaude\t3\t/w/host\t/w/lic/a\tclaude -p --model opus -n host --output-format json',
    'A\t7001\tclaude\t777\t777\tsid-c\tS',
    'N\t9999\t5',
    'N\t7002\t7002',
    'N\t7002\tx',
    'N\t7002',
    '',
  ].join('\n')

  test('the N line puts the innermost pid on its process as nsPid; a line for no process, the same pid or no number changes nothing', () => {
    const facts = parseProcFacts(OUT)
    expect(facts.claude.map(one => [one.pid, one.nsPid])).toEqual([[7001, 23], [7002, undefined]])
    expect('nsPid' in (facts.claude[1] ?? {})).toBe(false)
    expect(facts.claude.map(sessionsPid)).toEqual([23, 7002])
    // An N line before its P line counts the same.
    expect(parseProcFacts('N\t7001\t23\nP\t7001\tclaude\t3\t\t\tclaude -p\n').claude[0]?.nsPid).toBe(23)
  })

  test('the Abort check is the same: the A line of the host pid, which the probe made from the file of the pid inside', () => {
    const facts = parseProcFacts(OUT)
    const entry: SessionEntry = { pid: 7001, ns_pid: 23, session_id: 'sid-c', config_dir: '/w/lic/b', devcontainer: DEVCONTAINER }
    expect(isPidAlive(entry, facts)).toBe(true)
    expect(rowStatus(entry, facts)).toBe('alive')
    expect(isPidAlive({ ...entry, session_id: 'sid-other' }, facts)).toBe(false)
    expect(abortCheck(entry, facts, false)).toEqual({ isAlive: true, text: 'alive: /w/lic/b/sessions/23.json names session sid-c with procStart 777, and /proc/7001/stat field 22 is 777' })
    // A worker of this machine: the file of its pid, as it was.
    expect(abortCheck({ pid: 7001, session_id: 'sid-c', config_dir: '/w/lic/b' }, facts, false).text).toContain('/w/lic/b/sessions/7001.json names session sid-c')
    expect(entrySessionsPid(entry)).toBe(23)
    expect(entrySessionsPid({ pid: 7001 })).toBe(7001)
    expect(entrySessionsPid({ ns_pid: 23 })).toBeUndefined()
  })

  test('the config dirs the Linux probe is given: those of the devcontainer launches in flight and of the entries that record a devcontainer, each once; none for host workers', () => {
    const host: SessionEntry = { pid: 1, session_id: 'a', config_dir: '/w/lic/a' }
    const inside: SessionEntry = { session_id: 'b', config_dir: '/w/lic/b', devcontainer: DEVCONTAINER }
    expect(containerProbeDirs([host])).toEqual([])
    expect(containerProbeDirs([host, inside, { ...inside, session_id: 'c' }])).toEqual(['/w/lic/b'])
    expect(containerProbeDirs([host, inside], ['/w/lic/c', '/w/lic/b', ''])).toEqual(['/w/lic/c', '/w/lic/b'])
  })
})

describe('the registry entry of a devcontainer worker', () => {
  const args: LaunchArgs = { dir: '/w/work/app/', prompt_file: '/w/runs/p.md', model: 'opus', effort: 'high', title: 'T', ...PATHS }
  const files = { result: '/w/runs/r.json', err: '/w/runs/r.err' }

  test('pid is the host pid, ns_pid the pid inside, devcontainer the two paths', () => {
    const entry = newRegistryEntry(args, { configDir: '/w/lic/b' }, 7001, SID, files, { name: 'work' }, 1700, {}, 23)
    expect(entry).toMatchObject({ pid: 7001, ns_pid: 23, devcontainer: DEVCONTAINER, session_id: SID, config_dir: '/w/lic/b', cwd: '/w/work/app', name: 'work' })
    // A container that shares the host's pid namespace: the pid inside is the pid.
    expect(newRegistryEntry(args, { configDir: '/w/lic/b' }, 7001, SID, files, { name: 'work' }, 1700)).toMatchObject({ pid: 7001, ns_pid: 7001, devcontainer: DEVCONTAINER })
    // Registered from its result file, with no pid: no pid inside either.
    const ended = newRegistryEntry(args, { configDir: '/w/lic/b' }, undefined, SID, files, { name: 'work' }, 1700)
    expect('pid' in ended || 'ns_pid' in ended).toBe(false)
    expect(ended.devcontainer).toEqual(DEVCONTAINER)
  })

  test('a host worker has neither field', () => {
    const { devcontainer_workspace: _workspace, devcontainer_config: _config, ...host } = args
    const entry = newRegistryEntry(host, { configDir: '/w/lic/b' }, 7001, SID, files, { name: 'work' }, 1700)
    expect('ns_pid' in entry || 'devcontainer' in entry).toBe(false)
  })

  test('a resume replaces the pid inside of the run before; the harvest drops it with the pid and keeps the devcontainer', () => {
    const first = newRegistryEntry(args, { configDir: '/w/lic/b' }, 7001, SID, files, { name: 'work' }, 1700, {}, 23)
    const text = `${JSON.stringify([first], null, 2)}\n`
    const merged = mergeCompletion(text, SID, { kind: 'clean', summary: 'clean: done' }, 1800)
    expect(merged.changed && 'pid' in merged.entry).toBe(false)
    expect(merged.changed && 'ns_pid' in merged.entry).toBe(false)
    expect(merged.changed && merged.entry.devcontainer).toEqual(DEVCONTAINER)
    const again = newRegistryEntry(args, { configDir: '/w/lic/b', resumeSid: SID }, 7050, SID, files, { name: 'work' }, 1900, {}, 41)
    const resumed = registerEntry(merged.changed ? merged.text : '', again, 'resume')
    expect(resumed.ok && JSON.parse(resumed.text)).toMatchObject([{ pid: 7050, ns_pid: 41, devcontainer: DEVCONTAINER }])
    const finished = registerFinished(text, { ...again, pid: 7050, ns_pid: 41 }, 'resume')
    const [ended] = finished.ok ? (JSON.parse(finished.text) as Record<string, unknown>[]) : []
    expect(ended === undefined || 'pid' in ended || 'ns_pid' in ended).toBe(false)
  })
})

describe('a stop whose container was not found', () => {
  const tree = {
    root: { pid: 7001, ppid: 6999, start: '777', state: 'S', comm: 'claude' },
    rootStartNow: '777',
    descendants: [
      { pid: 7002, ppid: 7001, start: '778', state: 'S', comm: 'bash' },
      { pid: 7003, ppid: 7001, start: '779', state: 'Z', comm: 'sleep' },
    ],
    ancestors: [1],
  }

  test('every process is answered as not signalled and as it was listed, never gone', () => {
    const report = containerless(tree, 'no container')
    expect(report.steps).toEqual([7001, 7002, 7003].map(pid => ({ kind: 'skip', pid, reason: 'container' })))
    expect(report.final).toEqual([{ pid: 7001, status: 'alive', state: 'S' }, { pid: 7002, status: 'alive', state: 'S' }, { pid: 7003, status: 'exited', state: 'Z' }])
    expect(report.notes).toEqual(['no container'])
  })

  test('the proof says so, and says the worker is still alive', () => {
    const entry: SessionEntry = { title: 'T', pid: 7001, ns_pid: 23, session_id: SID, config_dir: '/w/lic/b', devcontainer: DEVCONTAINER }
    const check = { isAlive: true, text: 'alive' }
    const text = stopProofText({ entry, before: check, report: containerless(tree, noContainerText(DEVCONTAINER)), after: check, isWindows: false })
    expect(text).toContain(`It runs in a devcontainer (workspace ${WORKSPACE}, config ${CONFIG}): pid 7001 is its pid on the host, 23 inside the container.`)
    expect(text).toContain('- not signalled: 7001 (claude): the running container of its devcontainer was not found, so no signal could be sent to it')
    expect(text).toContain(`Note: no running container was found for the devcontainer (workspace ${WORKSPACE}, config ${CONFIG}); start it with: devcontainer up `)
    expect(text).toContain('Result: pid 7001 is STILL ALIVE after the stop')
    expect(text).toContain('Surviving descendants: 7002 (bash) still alive')
    // A host worker's proof has no such line.
    const { devcontainer: _container, ns_pid: _inner, ...host } = entry
    expect(stopProofText({ entry: host, before: check, after: check, isWindows: false }).includes('devcontainer')).toBe(false)
  })
})

// ---------------------------------------------------------------- through the plugin, on the simulated machine

const CLAUDE = `${HOME}/.claude`
const LIC = `${CLAUDE}/second`
const CONTAINER_ID = '0123456789ab'
const PICK_OPTIONS = { ...OPTIONS, licencePickCommand: '/w/bin/pick --need {need}' }
const LAUNCH = { dir: WORKSPACE, model: 'haiku', effort: 'low', title: 'container launch', prompt: 'Reply PONG.', config_dir: 'second', session_name: 'work', ...PATHS }
const UP = `devcontainer up --workspace-folder '${WORKSPACE}' --config '${CONFIG}'`

const tool = (name: string) => `mcp__session-control__${name}`
const answerOf = async ($: { tool: { call: (e: never) => Promise<unknown> } }, name: string, input: Record<string, unknown> = {}) => {
  const answer = (await $.tool.call({ tool: tool(name), ...input } as never)) as { result?: unknown; deny?: unknown; text?: unknown }
  return String(answer.result ?? answer.deny ?? answer.text ?? '')
}
const registry = (world: World) => JSON.parse(world.files.get(REGISTRY) ?? '[]') as Record<string, unknown>[]
const bashCommands = (world: World) => world.passed.filter(one => one.tool === 'Bash').map(one => String(one.input.command))
const dockerRuns = (world: World) => world.runs.filter(argv => argv[0] === 'docker')
const DOCKER_PS = ['docker', 'ps', '-q', '--filter', `label=devcontainer.local_folder=${WORKSPACE}`, '--filter', `label=devcontainer.config_file=${CONFIG}`]
const resultText = (report: string) => JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: report, session_id: SID, total_cost_usd: 0.5, num_turns: 3, duration_ms: 60_000 })

/** The orchestrator, two licences (the default one and `second`, which the container mounts), a picker, and the devcontainer running. */
function seed(world: World, entries: Record<string, unknown>[] = []): void {
  seedOrch(world, { entries })
  for (const dir of [CLAUDE, LIC]) for (const file of ['.credentials.json', '.claude.json']) world.files.set(`${dir}/${file}`, '{}')
  world.containers.set(devcontainerKey(WORKSPACE, CONFIG), { id: CONTAINER_ID, configDir: LIC })
  world.commands.set('/w/bin/pick', () => ({ stdout: `${CLAUDE}\n`, exitCode: 0 }))
  world.launch = { cwd: WORKSPACE, sid: SID, isFound: true }
}

describe('launch_worker inside a devcontainer', () => {
  test('a fresh launch: the container is looked for, the worker starts through devcontainer exec, and is registered with its host pid, its pid inside and the devcontainer', { options: PICK_OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    const text = await answerOf($, 'launch_worker', LAUNCH)
    const [entry] = registry(world)
    const stamp = new Date(NOW_MS).toISOString().replace(/[-:T]/g, '').slice(0, 14)
    expect(entry).toMatchObject({ title: 'container launch', pid: 7001, ns_pid: 23, devcontainer: DEVCONTAINER, session_id: SID, name: 'work', config_dir: LIC, cwd: WORKSPACE, model: 'haiku', effort: 'low', result_file: `${RUNS}/${stamp}-container-launch.json` })
    expect(text).toContain(`Launched pid 7001, session ${SID}, config_dir ${LIC}, registered. Name: work; socket: none.`)
    expect(text).toContain(` It runs in a devcontainer (workspace ${WORKSPACE}, config ${CONFIG}). Pid 7001 is its pid on this host, 23 inside the container. Its messaging socket is inside the container: a message sent to it while it runs may not arrive.`)
    expect(text).toContain(' Licence: second (config_dir given; the licence picker was not run).')
    // The picker did not run; docker was asked once, for the container of the two paths, before the launch.
    expect(world.runs.filter(argv => argv[0] === '/w/bin/pick')).toEqual([])
    expect(dockerRuns(world)).toEqual([DOCKER_PS])
    // The one command the launch ran, word for word.
    expect(bashCommands(world)).toEqual([
      `cd '${WORKSPACE}' && devcontainer exec --workspace-folder '${WORKSPACE}' --config '${CONFIG}' ` +
        `sh -c 'cd '\\''${WORKSPACE}'\\'' && CLAUDE_CODE_EFFORT_LEVEL='\\''low'\\'' exec timeout --signal=TERM --kill-after=30s 10740s ` +
        `claude -p --model '\\''haiku'\\'' -n '\\''work'\\'' --settings '\\''{"crossSessionInbound":"accept"}'\\'' --dangerously-skip-permissions --output-format json' ` +
        `< '${RUNS}/work.prompt.md' > '${RUNS}/${stamp}-container-launch.json' 2> '${RUNS}/${stamp}-container-launch.err'`,
    ])
    expect(world.passed.find(one => one.tool === 'Bash')?.input).toMatchObject({ run_in_background: true, timeout: 180 * 60_000 })
    // The prompt the worker reads on stdin is the file the mod wrote on the host.
    expect(world.files.get(`${RUNS}/work.prompt.md`)).toContain('Reply PONG.')
    // The session id came from the file of the pid inside; the host pid has no file.
    expect(world.files.has(`${LIC}/sessions/23.json`)).toBe(true)
    expect(world.files.has(`${LIC}/sessions/7001.json`)).toBe(false)
  })

  test('the session id is read from the file of the pid inside, never from the host pid\'s file an earlier process left', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    world.launch = { cwd: WORKSPACE, sid: SID, isFound: true, nsPid: 41 }
    world.files.set(`${LIC}/sessions/7001.json`, JSON.stringify({ pid: 7001, sessionId: 'dead0000-0000-4000-8000-000000000000', cwd: WORKSPACE, procStart: '777', messagingSocketPath: '/tmp/stale.sock' }))
    await startOrch($)
    const text = await answerOf($, 'launch_worker', LAUNCH)
    expect(text).toContain(`Launched pid 7001, session ${SID}, config_dir ${LIC}, registered.`)
    expect(registry(world)[0]).toMatchObject({ pid: 7001, ns_pid: 41, session_id: SID })
    expect(registry(world)[0]?.socket_path).toBeUndefined()
  })

  test('counted alive by the poll while it runs, shown with its devcontainer, then harvested from its result file', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    await answerOf($, 'launch_worker', LAUNCH)
    await poll(world, 60)
    expect(registry(world)[0]).toMatchObject({ pid: 7001, ns_pid: 23 })
    expect(registry(world)[0]?.outcome).toBeUndefined()
    const listed = await answerOf($, 'list_sessions')
    expect(listed.split('\n')[0]).toBe('1 session row: 1 running.')
    expect(listed).toContain(`| pid 7001 | `)
    expect(listed).toContain(`| config_dir ${LIC} | devcontainer workspace ${WORKSPACE}, config ${CONFIG} (pid 23 inside) | outcome - |`)
    expect(listed.includes('orphan')).toBe(false)
    expect(world.toasts.some(one => one.startsWith('Session killed') || one.startsWith('Session finished'))).toBe(false)
    // A file of the pid inside with another start (the container restarted, the pid given out again) is no proof of life.
    world.files.set(`${LIC}/sessions/23.json`, JSON.stringify({ pid: 23, sessionId: SID, cwd: WORKSPACE, procStart: '555' }))
    expect(await answerOf($, 'stop_worker', { session_id: SID })).toContain(`${LIC}/sessions/23.json has procStart 555, /proc/7001/stat field 22 is 777`)
    world.files.set(`${LIC}/sessions/23.json`, JSON.stringify({ pid: 23, sessionId: SID, cwd: WORKSPACE, procStart: '777' }))
    // It ends: the process is gone on the host, its result is in the host file the launch redirected to.
    world.table.procs.delete(7001)
    world.files.set(String(registry(world)[0]?.result_file), resultText('The run report: PONG was answered from inside the container.'))
    await poll(world, 10)
    const [ended] = registry(world)
    expect(ended?.pid).toBeUndefined()
    expect(ended?.ns_pid).toBeUndefined()
    expect(ended).toMatchObject({ devcontainer: DEVCONTAINER, reported: false, outcome: { kind: 'clean', summary: 'clean: The run report: PONG was answered from inside the container.' } })
    expect((await answerOf($, 'list_sessions')).split('\n')[1]).toContain(`| config_dir ${LIC} | devcontainer workspace ${WORKSPACE}, config ${CONFIG} | outcome clean `)
  })

  test('a resume runs in the same devcontainer without the two paths, under its entry\'s licence; never on the host', { options: PICK_OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    await answerOf($, 'launch_worker', LAUNCH)
    world.table.procs.delete(7001)
    world.files.set(String(registry(world)[0]?.result_file), resultText('The first run report: the work is half done, the rest follows.'))
    world.files.set(`${LIC}/projects/-w-work/${SID}.jsonl`, '{}\n')
    await poll(world, 10)
    expect(registry(world)[0]?.pid).toBeUndefined()
    world.launch = { cwd: WORKSPACE, sid: SID, isFound: true, pid: 7050, nsPid: 41 }
    const text = await answerOf($, 'launch_worker', { resume_sid: SID, prompt: 'Continue.' })
    expect(text).toContain(`Launched pid 7050, session ${SID}, config_dir ${LIC}, registered.`)
    expect(text).toContain(`It runs in a devcontainer (workspace ${WORKSPACE}, config ${CONFIG}). Pid 7050 is its pid on this host, 41 inside the container.`)
    const resumed = bashCommands(world)[1] ?? ''
    const words = shellWords(resumed)
    expect(words.slice(0, 11)).toEqual(['cd', WORKSPACE, '&&', 'devcontainer', 'exec', '--workspace-folder', WORKSPACE, '--config', CONFIG, 'sh', '-c'])
    expect(words[11]).toContain(`claude -p --model 'haiku' --resume '${SID}' -n 'work' --settings `)
    expect(resumed.includes('CLAUDE_CONFIG_DIR')).toBe(false)
    expect(registry(world)).toHaveLength(1)
    expect(registry(world)[0]).toMatchObject({ pid: 7050, ns_pid: 41, devcontainer: DEVCONTAINER, config_dir: LIC })
    expect(registry(world)[0]?.outcome).toBeUndefined()
    expect(dockerRuns(world)).toEqual([DOCKER_PS, DOCKER_PS])
    expect(world.runs.filter(argv => argv[0] === '/w/bin/pick')).toEqual([])
    // Another devcontainer for the same session is refused; so is the resume while its container does not run.
    world.table.procs.delete(7050)
    world.files.set(String(registry(world)[0]?.result_file), resultText('The second run report: the work is done and nothing is left over.'))
    await poll(world, 10)
    expect(await answerOf($, 'launch_worker', { resume_sid: SID, prompt: 'Continue.', devcontainer_workspace: WORKSPACE, devcontainer_config: '/w/work/.devcontainer/other.json' })).toBe(
      `session-control: refused: a resume runs in its entry's own devcontainer (workspace ${WORKSPACE}, config ${CONFIG}), not another one: leave devcontainer_workspace and devcontainer_config out; nothing was launched`,
    )
    world.containers.clear()
    expect(await answerOf($, 'launch_worker', { resume_sid: SID, prompt: 'Continue.' })).toBe(
      `session-control: refused: no running container was found for the devcontainer (workspace ${WORKSPACE}, config ${CONFIG}); start it with: ${UP}; nothing was launched`,
    )
    expect(bashCommands(world)).toHaveLength(2)
  })

  test('a worker whose sessions file comes late is registered by the poll, with its pid inside', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    world.launch = { cwd: WORKSPACE, sid: SID, isFound: true, isFileLate: true }
    await startOrch($)
    const text = await answerOf($, 'launch_worker', LAUNCH)
    expect(text).toContain('Started in the background, but no claude process for it appeared within 30 s: it is not registered yet.')
    expect(text).toContain(`It runs in a devcontainer (workspace ${WORKSPACE}, config ${CONFIG}).`)
    expect(registry(world)).toEqual([])
    world.files.set(`${LIC}/sessions/23.json`, JSON.stringify({ pid: 23, sessionId: SID, cwd: WORKSPACE, procStart: '777' }))
    await poll(world, 10)
    expect(registry(world)[0]).toMatchObject({ pid: 7001, ns_pid: 23, devcontainer: DEVCONTAINER, session_id: SID, config_dir: LIC })
    await poll(world, 30)
    expect(registry(world)[0]?.outcome).toBeUndefined()
    expect((await answerOf($, 'list_sessions')).includes('orphan')).toBe(false)
  })
})

describe('launch_worker inside a devcontainer: the refusals', () => {
  /** A refused launch started nothing, ran no picker, wrote no prompt file and left the registry as it was. */
  const expectNothing = (world: World, before: string | undefined) => {
    expect(bashCommands(world)).toEqual([])
    expect(world.runs.filter(argv => argv[0] === '/w/bin/pick')).toEqual([])
    expect([...world.files.keys()].filter(key => key.startsWith(`${RUNS}/`))).toEqual([])
    expect(world.files.get(REGISTRY)).toBe(before)
  }

  test('one path alone, a path not absolute, a dir outside the workspace, no config_dir: refused before docker is asked', { options: PICK_OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    const before = world.files.get(REGISTRY)
    const { devcontainer_config: _config, ...onlyWorkspace } = LAUNCH
    const { devcontainer_workspace: _workspace, ...onlyConfig } = LAUNCH
    const { config_dir: _dir, ...noLicence } = LAUNCH
    const end = '; nothing was launched'
    expect(await answerOf($, 'launch_worker', onlyWorkspace)).toBe(`session-control: refused: devcontainer_workspace and devcontainer_config are given together or not at all; devcontainer_config is missing${end}`)
    expect(await answerOf($, 'launch_worker', onlyConfig)).toBe(`session-control: refused: devcontainer_workspace and devcontainer_config are given together or not at all; devcontainer_workspace is missing${end}`)
    expect(await answerOf($, 'launch_worker', { ...LAUNCH, devcontainer_config: '.devcontainer/devcontainer.json' })).toBe(`session-control: refused: devcontainer_config must be an absolute path on this host${end}`)
    expect(await answerOf($, 'launch_worker', { ...LAUNCH, devcontainer_workspace: 'work' })).toBe(`session-control: refused: devcontainer_workspace must be an absolute path on this host${end}`)
    expect(await answerOf($, 'launch_worker', { ...LAUNCH, dir: '/w/elsewhere' })).toBe(
      `session-control: refused: dir /w/elsewhere is not the devcontainer workspace ${WORKSPACE} or a folder under it: the container mounts the workspace at the same path, and the worker's dir must be there inside${end}`,
    )
    expect(await answerOf($, 'launch_worker', noLicence)).toBe(
      `session-control: refused: a launch inside a devcontainer needs config_dir, the host licence directory the container mounts as its own config directory (list_licences names the licences); the licence picker is not run for it${end}`,
    )
    expect(dockerRuns(world)).toEqual([])
    expectNothing(world, before)
  })

  test('no running container for the two paths: refused, naming the command that starts it; a docker that fails is told', { options: PICK_OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    const before = world.files.get(REGISTRY)
    // A container of the same workspace started with another configuration file is not this devcontainer.
    world.containers.clear()
    world.containers.set(devcontainerKey(WORKSPACE, '/w/work/.devcontainer/other.json'), { id: 'fedcba987654', configDir: LIC })
    expect(await answerOf($, 'launch_worker', LAUNCH)).toBe(
      `session-control: refused: no running container was found for the devcontainer (workspace ${WORKSPACE}, config ${CONFIG}); start it with: ${UP}; nothing was launched`,
    )
    expect(dockerRuns(world)).toEqual([DOCKER_PS])
    world.breaks.add('docker')
    expect(await answerOf($, 'launch_worker', LAUNCH)).toBe(
      `session-control: refused: no running container was found for the devcontainer (workspace ${WORKSPACE}, config ${CONFIG}): docker ps failed (exit 1): Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?; start it with: ${UP}; nothing was launched`,
    )
    expectNothing(world, before)
  })

  test('a host launch asks docker nothing and runs the host line', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    const { devcontainer_workspace: _workspace, devcontainer_config: _config, ...host } = LAUNCH
    const text = await answerOf($, 'launch_worker', host)
    expect(text).toContain(`Launched pid 7001, session ${SID}, config_dir ${LIC}, registered.`)
    expect(text.includes('devcontainer')).toBe(false)
    expect(dockerRuns(world)).toEqual([])
    expect(bashCommands(world)[0]).toStartWith(`cd '${WORKSPACE}' && CLAUDE_CONFIG_DIR='${LIC}' CLAUDE_CODE_EFFORT_LEVEL='low' claude -p --model 'haiku' -n 'work' `)
    expect('ns_pid' in (registry(world)[0] ?? {}) || 'devcontainer' in (registry(world)[0] ?? {})).toBe(false)
    expect((await answerOf($, 'list_sessions')).includes('devcontainer')).toBe(false)
  })
})

describe('stop_worker on a devcontainer worker', () => {
  /** The launched worker with a child and a grandchild inside the container, as the host lists them. */
  async function launched($: Parameters<typeof answerOf>[0] & Parameters<typeof startOrch>[0], world: World): Promise<void> {
    seed(world)
    await startOrch($)
    await answerOf($, 'launch_worker', LAUNCH)
    world.table.procs.set(7002, { ppid: 7001, start: '778', state: 'S', comm: 'bash', nsPid: 24 })
    world.table.procs.set(7003, { ppid: 7002, start: '779', state: 'S', comm: 'sleep', nsPid: 25, isStubborn: true })
  }

  test('the tree is listed on the host and every signal is sent inside the container, to the pid each process has there', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    await launched($, world)
    const text = await answerOf($, 'stop_worker', { session_id: SID, reason: 'wrong assignment' })
    const inside = (pid: number) => ({ container: CONTAINER_ID, pid })
    expect(world.table.signals).toEqual([
      { pid: 7001, signal: 'TERM', inside: inside(23) },
      { pid: 7002, signal: 'TERM', inside: inside(24) },
      { pid: 7003, signal: 'TERM', inside: inside(25) },
      { pid: 7003, signal: 'KILL', inside: inside(25) },
    ])
    expect([...world.table.procs.keys()].filter(pid => pid >= 7001 && pid <= 7003)).toEqual([])
    // docker ps for the launch, and once more for the stop: the container is looked for again, after the tree was listed.
    expect(dockerRuns(world)).toEqual([DOCKER_PS, DOCKER_PS])
    const helperOps = world.runs.filter(argv => argv[0] === 'node' && ['processTree', 'stopProcesses'].includes(argv[2] ?? '')).map(argv => argv[2])
    expect(helperOps).toEqual(['processTree', 'stopProcesses'])
    expect(world.runs.findIndex(argv => argv[2] === 'processTree') < world.runs.findLastIndex(argv => argv[0] === 'docker')).toBe(true)
    expect(text).toContain(`stop_worker: session ${SID} "container launch", name work, pid 7001.`)
    expect(text).toContain(`It runs in a devcontainer (workspace ${WORKSPACE}, config ${CONFIG}): pid 7001 is its pid on the host, 23 inside the container. The tree is listed and every check is made on the host; each signal is sent inside its container (docker exec -u 0 <container id> kill).`)
    expect(text).toContain(`Abort check before: alive: ${LIC}/sessions/23.json names session ${SID} with procStart 777, and /proc/7001/stat field 22 is 777.`)
    expect(text).toContain('SIGTERM to 7001 (claude): exit code 0')
    expect(text).toContain('SIGKILL to 7003 (sleep): exit code 0')
    expect(text).toContain('Result: pid 7001 is dead: the Abort check fails after the stop')
    expect(text).toContain('Surviving descendants: none.')
  })

  test('its container not found: nothing is signalled, every process is answered as not signalled and the worker as still alive', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    await launched($, world)
    world.containers.clear()
    const text = await answerOf($, 'stop_worker', { session_id: SID })
    expect(world.table.signals).toEqual([])
    expect([...world.table.procs.keys()].filter(pid => pid >= 7001 && pid <= 7003)).toEqual([7001, 7002, 7003])
    expect(world.runs.some(argv => argv[0] === 'node' && argv[2] === 'stopProcesses')).toBe(false)
    for (const one of ['7001 (claude)', '7002 (bash)', '7003 (sleep)']) expect(text).toContain(`- not signalled: ${one}: the running container of its devcontainer was not found, so no signal could be sent to it`)
    expect(text).toContain(`Note: no running container was found for the devcontainer (workspace ${WORKSPACE}, config ${CONFIG}); start it with: ${UP}. No signal was sent: its processes can only be signalled inside it.`)
    expect(text).toContain('Result: pid 7001 is STILL ALIVE after the stop: it is a live worker; report it as running, never as stopped.')
    expect(text).toContain('Surviving descendants: 7002 (bash) still alive; 7003 (sleep) still alive')
    expect(text.includes('is dead')).toBe(false)
    expect(registry(world)[0]).toMatchObject({ pid: 7001, ns_pid: 23 })
  })

  test('a host worker\'s stop is as it was: no docker, the signals sent directly', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    await startOrch($)
    const { devcontainer_workspace: _workspace, devcontainer_config: _config, ...host } = LAUNCH
    await answerOf($, 'launch_worker', host)
    const text = await answerOf($, 'stop_worker', { session_id: SID })
    expect(world.table.signals).toEqual([{ pid: 7001, signal: 'TERM' }])
    expect(dockerRuns(world)).toEqual([])
    expect(text.includes('devcontainer')).toBe(false)
    expect(text).toContain('Result: pid 7001 is dead')
  })
})

describe('a session held by a process inside a container', () => {
  const OWN = '50000000-aaaa-4bbb-8ccc-000000000005'
  const take = { resume_sid: OWN, dir: WORKSPACE, model: 'haiku', effort: 'low', title: 'own session', prompt: 'Continue the work.', config_dir: 'second', ...PATHS }

  test('a take-over is refused while a container process holds the session by the file of its pid inside; a file an earlier process of that pid left holds nothing', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    seed(world)
    world.launch = { cwd: WORKSPACE, sid: OWN, isFound: true }
    world.files.set(`${LIC}/projects/-w-work/${OWN}.jsonl`, '{}\n')
    // An interactive claude inside the container: the host reads no cwd and no environment of it.
    world.table.procs.set(5200, { ppid: 1, start: '9000', state: 'S', comm: 'claude', nsPid: 23, claude: { cwd: '', configDir: '', cmdline: 'claude' } })
    world.files.set(`${LIC}/sessions/23.json`, JSON.stringify({ pid: 23, sessionId: OWN, cwd: WORKSPACE, procStart: '9000' }))
    await startOrch($)
    expect(await answerOf($, 'launch_worker', take)).toBe(`session-control: refused: pid 5200 holds session ${OWN}: a session is taken over only once no process has it`)
    expect(bashCommands(world)).toEqual([])
    // The same file with another start is an earlier process's: the process of today holds nothing, and the take-over goes ahead.
    world.files.set(`${LIC}/sessions/23.json`, JSON.stringify({ pid: 23, sessionId: OWN, cwd: WORKSPACE, procStart: '4000' }))
    world.launch = { cwd: WORKSPACE, sid: OWN, isFound: true, nsPid: 41 }
    const text = await answerOf($, 'launch_worker', take)
    expect(text).toContain(`Launched pid 7001, session ${OWN}, config_dir ${LIC}, registered.`)
    expect(text).toContain(' Taken over: the session had no registry entry.')
    expect(registry(world)[0]).toMatchObject({ pid: 7001, ns_pid: 41, devcontainer: DEVCONTAINER, session_id: OWN })
  })
})
